import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "./StockRequestDetailPage.css";

const normalizeScanCode = value =>
  String(value || "")
    .replace(/[\r\n\t]/g, "")
    .trim()
    .toUpperCase();

const getQuantity = value =>
  Math.max(0, Number(value) || 0);

export default function StockRequestDetailPage({
  apiBaseUrl,
  requestIds,
  requestId,
  onBack
}) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanned, setScanned] = useState({});
  const [wrongCounts, setWrongCounts] = useState({});
  const [updatingRequests,setUpdatingRequests]=useState({});
  const [updatedRequests,setUpdatedRequests]=useState({});
  const [requestErrors,setRequestErrors]=useState({});
  const pendingRequestsRef=useRef(new Set());
  const loadVersionRef=useRef(0);
  const [message, setMessage] = useState({
    text: "Ready to scan.",
    type: ""
  });

  const inputRef = useRef(null);

  // Normalize and remove duplicate request IDs.
  const requestKey=String(requestIds??requestId??"");
  const ids = useMemo(() => {
    const values=requestKey.split(",");

    return [...new Set(
      values
        .map(id => String(id).trim())
        .filter(id => /^\d+$/.test(id))
    )];
  }, [requestKey]);

  // Fetch every request separately.
  useEffect(() => {
    let active = true;
    loadVersionRef.current++;
    pendingRequestsRef.current.clear();

    const loadRequests = async () => {
      setLoading(true);
      setError("");
      setRequests([]);
      setScanned({});
      setWrongCounts({});
      setUpdatingRequests({});
      setUpdatedRequests({});
      setRequestErrors({});
      setMessage({
        text: "Ready to scan.",
        type: ""
      });

      if (!ids.length) {
        setError("No valid stock request IDs provided.");
        setLoading(false);
        return;
      }

      try {
        const results = await Promise.all(
          ids.map(async requestId => {
            const response = await axios.get(
              `${apiBaseUrl}/stock-requests/${encodeURIComponent(requestId)}`
            );

            if (
              !response.data?.status ||
              !response.data?.data
            ) {
              throw new Error(
                `Invalid response for request ${requestId}.`
              );
            }

            return {
              requestId,
              detail: response.data.data
            };
          })
        );

        if (active) {
          setRequests(results);
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.error ||
            err.response?.data?.message ||
            err.message ||
            "Unable to load stock requests."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadRequests();

    return () => {
      active = false;
      loadVersionRef.current++;
    };
  }, [apiBaseUrl, ids]);

  // Build one combined product list while retaining request ownership.
  const entries = useMemo(() => {
    let globalIndex = 0;

    return requests.flatMap(({ requestId, detail }, requestIndex) => {
      const records = Array.isArray(detail.records)
        ? detail.records
        : [];

      return records.map((record, recordIndex) => ({
        index: globalIndex++,
        requestIndex,
        requestId,
        recordIndex,
        code: normalizeScanCode(record.product_code),
        description:
          record.product_description ||
          record.product_name ||
          "-",
        required: getQuantity(record.request_qty),
        record
      }));
    });
  }, [requests]);

  const requiredTotal = entries.reduce(
    (total, entry) => total + entry.required,
    0
  );

  const scannedTotal = entries.reduce(
    (total, entry) =>
      total + (scanned[entry.index] || 0),
    0
  );

  const complete = entries.every(
    entry =>
      (scanned[entry.index] || 0) === entry.required
  );

  const showMessage = (text, type = "") => {
    setMessage({ text, type });
  };

  // Scan across ALL requests.
  // Matching product codes are checked in request order.
  const scanProduct = value => {
    const code = normalizeScanCode(value);

    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.focus();
    }

    if (!code) {
      showMessage("Scan a product code first.", "wrong");
      return;
    }

    const matches = entries.filter(
      entry => entry.code === code
    );

    if (!matches.length) {
      setWrongCounts(current => ({
        ...current,
        [code]: (current[code] || 0) + 1
      }));

      showMessage(
        `Wrong code: ${code} is not in any selected request.`,
        "wrong"
      );
      return;
    }

    const entry = matches.find(
      candidate =>
        (scanned[candidate.index] || 0) <
        candidate.required
    );

    if (!entry) {
      const wrongCode = `${code} (extra)`;

      setWrongCounts(current => ({
        ...current,
        [wrongCode]: (current[wrongCode] || 0) + 1
      }));

      showMessage(
        `Wrong quantity: ${code} is already fully scanned across all requests.`,
        "wrong"
      );
      return;
    }

    const nextCount =
      (scanned[entry.index] || 0) + 1;

    const nextScanned = {
      ...scanned,
      [entry.index]: nextCount
    };

    setScanned(nextScanned);

    const nextTotal = entries.reduce(
      (total, candidate) =>
        total + (nextScanned[candidate.index] || 0),
      0
    );

    const nextComplete = entries.every(
      candidate =>
        (nextScanned[candidate.index] || 0) ===
        candidate.required
    );

    const requestCode =
      requests[entry.requestIndex]?.detail?.request_code ||
      entry.requestId;

    showMessage(
      nextComplete
        ? "All product codes and quantities across all requests match."
        : `${code}: ${nextCount} / ${entry.required} scanned. Request ${requestCode}. Total: ${nextTotal} / ${requiredTotal}.`,
      "correct"
    );
  };

  const updateRequestStatus=async(requestId,currentStatus)=>{
    const status=String(currentStatus||"").trim().toLowerCase();
    const nextStatus=status==="new"?"Approved":status==="approved"?"Closed":null;
    const requestEntries=entries.filter(entry=>entry.requestId===requestId);
    if(!nextStatus||pendingRequestsRef.current.has(requestId)||updatedRequests[requestId]||!requestEntries.length||!requestEntries.every(entry=>(scanned[entry.index]||0)===entry.required))return;
    const version=loadVersionRef.current;
    pendingRequestsRef.current.add(requestId);
    setUpdatingRequests(prev=>({...prev,[requestId]:true}));
    setRequestErrors(prev=>({...prev,[requestId]:""}));
    try{
      const response=await axios.put(
        `${apiBaseUrl}/stock-requests/${encodeURIComponent(requestId)}/update`,
        {requested_branch_remark:"",request_status:nextStatus}
      );
      if(response.data?.status===false||response.data?.success===false||response.data?.error||String(response.headers?.["content-type"]||"").includes("text/html"))throw new Error(response.data?.message||"The server did not confirm the status update.");
      if(version===loadVersionRef.current)setUpdatedRequests(prev=>({...prev,[requestId]:nextStatus}));
    }catch(error){
      if(version===loadVersionRef.current)setRequestErrors(prev=>({...prev,[requestId]:error.response?.data?.error||error.response?.data?.message||error.message||"Unable to update request."}));
    }finally{
      if(version===loadVersionRef.current){
        pendingRequestsRef.current.delete(requestId);
        setUpdatingRequests(prev=>({...prev,[requestId]:false}));
        inputRef.current?.focus();
      }
    }
  };

  const resetScanner = () => {
    if(pendingRequestsRef.current.size)return;
    setScanned(Object.fromEntries(entries.filter(entry=>updatedRequests[entry.requestId]).map(entry=>[entry.index,entry.required])));
    setWrongCounts({});
    showMessage("Unsubmitted request scan counts reset.");

    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!loading && !error) {
      inputRef.current?.focus();
    }
  }, [loading, error]);

  
  if (loading) {
    return (
      <main className="request-detail-page">
        <div className="request-detail-message">
          Loading {ids.length} stock request(s)...
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="request-detail-page">
        <button
          className="request-back-button"
          onClick={onBack}
        >
          ← Back to Stock Requests
        </button>

        <div className="request-detail-message request-detail-error">
          {error}
        </div>
      </main>
    );
  }

  return (
    <main className="request-detail-page">

      <button
        className="request-back-button"
        onClick={onBack}
      >
        ← Back to Stock Requests
      </button>

      <h1>Combined Stock Request Scanner</h1>

      {/* Combined summary */}
      <section className="request-detail-summary">
        <div>
          <span>Total Requests</span>
          <strong>{requests.length}</strong>
        </div>

        <div>
          <span>Total Products</span>
          <strong>{entries.length}</strong>
        </div>

        <div>
          <span>Total Required Quantity</span>
          <strong>{requiredTotal}</strong>
        </div>
      </section>

      {/* Scanner */}
      <section className="request-scanner">

        <div className="request-scanner-top">
          <div>
            <h2>Scan Products</h2>
            <p>
              Scan any product belonging to the selected requests.
              Enter and Tab are accepted.
            </p>
          </div>

          <div className="request-scanner-controls">
            <input
              ref={inputRef}
              className="request-scan-input"
              type="text"
              inputMode="none"
              autoComplete="off"
              placeholder="Scan product code"
              aria-label="Product code scanner"
              onKeyDown={event => {
                if (
                  event.key === "Enter" ||
                  event.key === "Tab"
                ) {
                  event.preventDefault();
                  scanProduct(event.currentTarget.value);
                }
              }}
            />

            <button
              type="button"
              className="request-scan-submit"
              onClick={() =>
                scanProduct(inputRef.current?.value)
              }
            >
              Check Code
            </button>

            <button
              type="button"
              className="request-scan-reset"
              disabled={Object.values(updatingRequests).some(Boolean)}
              onClick={resetScanner}
            >
              Reset
            </button>
          </div>
        </div>

        <div
          className={`request-scan-message ${message.type}`}
        >
          {message.text}
        </div>

        <div className="request-scan-progress">
          <span>
            {scannedTotal} / {requiredTotal}
          </span>

          <div className="request-scan-progress-bar">
            <i
              style={{
                width: `${
                  requiredTotal
                    ? Math.min(
                        100,
                        (scannedTotal / requiredTotal) * 100
                      )
                    : 100
                }%`
              }}
            />
          </div>
        </div>

        <div className="request-scan-message">
          {complete
            ? "All selected requests are fully matched."
            : `${requiredTotal - scannedTotal} units remaining.`}
        </div>

        {Object.keys(wrongCounts).length > 0 && (
          <div className="request-wrong-scans">
            Wrong scans

            <div className="request-wrong-list">
              {Object.entries(wrongCounts).map(
                ([code, count]) => (
                  <span key={code}>
                    {code} × {count}
                  </span>
                )
              )}
            </div>
          </div>
        )}

      </section>

      {/* Separate products by original request */}
      {requests.map(({ requestId, detail }, requestIndex) => {
        const requestEntries = entries.filter(
          entry => entry.requestIndex === requestIndex
        );

        const requestRequired = requestEntries.reduce(
          (total, entry) => total + entry.required,
          0
        );

        const requestScanned = requestEntries.reduce(
          (total, entry) =>
            total + (scanned[entry.index] || 0),
          0
        );

        const requestComplete = requestEntries.length>0&&requestEntries.every(
          entry =>
            (scanned[entry.index] || 0) === entry.required
        );

        const originalStatus=String(detail.request_status||"").trim().toLowerCase();
        const canUpdate=["new","approved"].includes(originalStatus);
        const actionLabel=originalStatus==="new"?"Approve":"Close";

        const printUrl =
          `https://ssegroup.com.my/stockrequests/${encodeURIComponent(requestId)}/print?sortkey=product_code&sortorder=1`;

        return (
          <section
            key={requestId}
            className="request-combined-section"
          >

            <div className="request-combined-header">
              <div>
                <h2>
                  Request {detail.request_code || requestId}
                </h2>

                <p>
                  {detail.request_branch_name}
                  {" → "}
                  {detail.request_from_branch_name}
                </p>

                <p>
                  Status: {updatedRequests[requestId]||detail.request_status}
                </p>
              </div>

              <div className="request-combined-progress">
                <strong>
                  {requestScanned} / {requestRequired}
                </strong>

                <span>
                  {requestComplete ? "Matched" : "In Progress"}
                </span>
              </div>
            </div>

            <div className="request-detail-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Product Code</th>
                    <th>Description</th>
                    <th>Request Quantity</th>
                    <th>Scanned Quantity</th>
                    <th>Match</th>
                  </tr>
                </thead>

                <tbody>
                  {requestEntries.length === 0 ? (
                    <tr>
                      <td colSpan="6">
                        No products found.
                      </td>
                    </tr>
                  ) : (
                    requestEntries.map(entry => {
                      const count =
                        scanned[entry.index] || 0;

                      const matched =
                        count === entry.required;

                      return (
                        <tr key={entry.index}>
                          <td>{entry.recordIndex + 1}</td>

                          <td>{entry.code || "-"}</td>

                          <td>{entry.description}</td>

                          <td>{entry.required}</td>

                          <td className="scan-count">
                            {count} / {entry.required}
                          </td>

                          <td className="scan-result">
                            <span
                              className={
                                matched
                                  ? "matched"
                                  : count > 0
                                    ? "counting"
                                    : "pending"
                              }
                            >
                              {matched
                                ? "Matched"
                                : count > 0
                                  ? "Counting"
                                  : "Pending"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {requestErrors[requestId]&&<div className="request-action-error" role="alert">{requestErrors[requestId]}</div>}
            <footer className="request-print-actions">
              {requestComplete&&canUpdate&&(
                <button type="button" className="request-approve-button" disabled={updatingRequests[requestId]||Boolean(updatedRequests[requestId])} onClick={()=>updateRequestStatus(requestId,detail.request_status)}>
                  {updatingRequests[requestId]?"Updating...":updatedRequests[requestId]?`✓ ${updatedRequests[requestId]}`:actionLabel}
                </button>
              )}
              <a
                className="request-print-button"
                href={printUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Print Request A4
              </a>
            </footer>

          </section>
        );
      })}

      {/* Print all original requests */}
      <footer className="request-print-actions">
        <button
          type="button"
          className="request-print-button"
          onClick={() => {
            requests.forEach(({ requestId }) => {
              const url =
                `https://ssegroup.com.my/stockrequests/${encodeURIComponent(requestId)}/print?sortkey=product_code&sortorder=1`;

              window.open(url, "_blank", "noopener,noreferrer");
            });
          }}
        >
          Print All Requests
        </button>
      </footer>

    </main>
  );
}
