import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "./StockRequestDetailPage.css";

const normalizeScanCode = value =>
  String(value || "").replace(/[\r\n\t]/g, "").trim().toUpperCase();

const getRequestId = item =>
  String(
    item?.recordId ||
    item?.requestId ||
    item?.realRequestId ||
    ""
  ).trim();

const getRequestLabel = item =>
  String(
    item?.number ||
    item?.request_code ||
    item?.requestCode ||
    "Stock Request"
  );

const getRequestKey = (request, index) =>
  `${getRequestId(request) || getRequestLabel(request)}-${index}`;

export default function StockRequestDetailPage({
  apiBaseUrl,
  requestId,
  requestIds,
  requests,
  branch,
  direction,
  status,
  onBack
}) {
  const [details, setDetails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanned, setScanned] = useState({});
  const [wrongCounts, setWrongCounts] = useState({});
  const [message, setMessage] = useState({
    text: "Ready to scan.",
    type: ""
  });

  const inputRef = useRef(null);

  // Support both old single-request and new multiple-request navigation.
  const selectedRequests = useMemo(() => {
    if (Array.isArray(requests) && requests.length > 0) {
      return requests;
    }

    if (Array.isArray(requestIds) && requestIds.length > 0) {
      return requestIds.map(id =>
        typeof id === "object"
          ? id
          : { recordId: String(id), number: String(id) }
      );
    }

    if (requestId) {
      return [{
        recordId: String(requestId),
        number: String(requestId)
      }];
    }

    return [];
  }, [requests, requestIds, requestId]);

  // Load all selected requests using their real system IDs.
  useEffect(() => {
    let active = true;

    const loadDetails = async () => {
      try {
        setLoading(true);
        setError("");
        setDetails([]);
        setScanned({});
        setWrongCounts({});
        setMessage({
          text: "Ready to scan.",
          type: ""
        });

        if (!selectedRequests.length) {
          throw new Error("No stock requests selected.");
        }

        const uniqueRequests = [
          ...new Map(
            selectedRequests
              .map(item => [getRequestId(item), item])
              .filter(([id]) => Boolean(id))
          ).values()
        ];

        if (!uniqueRequests.length) {
          throw new Error("No valid stock request IDs found.");
        }

        const results = await Promise.all(
          uniqueRequests.map(async (item, index) => {
            const realId = getRequestId(item);

            try {
              const response = await axios.get(
                `${apiBaseUrl}/stock-requests/${encodeURIComponent(realId)}`
              );

              if (
                !response.data?.status ||
                !response.data?.data
              ) {
                throw new Error("Invalid stock request response.");
              }

              return {
                key: getRequestKey(item, index),
                realId,
                label: getRequestLabel(item),
                detail: response.data.data,
                records: Array.isArray(response.data.data.records)
                  ? response.data.data.records
                  : [],
                error: ""
              };
            } catch (err) {
              return {
                key: getRequestKey(item, index),
                realId,
                label: getRequestLabel(item),
                detail: null,
                records: [],
                error:
                  err.response?.data?.error ||
                  err.response?.data?.message ||
                  err.message ||
                  "Unable to load request."
              };
            }
          })
        );

        if (active) {
          setDetails(results);

          const failed = results.filter(item => item.error);

          if (failed.length) {
            setError(
              `${failed.length} of ${results.length} requests could not be loaded. Check the request sections below.`
            );
          }
        }
      } catch (err) {
        if (active) {
          setError(
            err.message || "Unable to load stock requests."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadDetails();

    return () => {
      active = false;
    };
  }, [apiBaseUrl, selectedRequests]);

  // Combine products from every selected request.
  const entries = useMemo(() => {
    return details.flatMap(request =>
      request.records.map((record, index) => ({
        key: `${request.key}-${index}`,
        requestKey: request.key,
        requestLabel: request.label,
        requestId: request.realId,
        index,
        code: normalizeScanCode(record.product_code),
        description:
          record.product_description ||
          record.product_name ||
          "-",
        required: Math.max(
          0,
          Number(record.request_qty) || 0
        )
      }))
    );
  }, [details]);

  const requiredTotal = entries.reduce(
    (total, entry) => total + entry.required,
    0
  );

  const scannedTotal = entries.reduce(
    (total, entry) =>
      total + (scanned[entry.key] || 0),
    0
  );

  const complete =
    entries.length > 0 &&
    entries.every(
      entry =>
        (scanned[entry.key] || 0) === entry.required
    );

  const showMessage = (text, type = "") => {
    setMessage({ text, type });
  };

  // Scan against ALL selected requests.
  const scanProduct = value => {
    const code = normalizeScanCode(value);

    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.focus();
    }

    if (!code) {
      showMessage(
        "Scan a product code first.",
        "wrong"
      );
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

    // If a product appears in multiple requests,
    // fill the first request with outstanding quantity.
    const entry = matches.find(
      candidate =>
        (scanned[candidate.key] || 0) <
        candidate.required
    );

    if (!entry) {
      const wrongCode = `${code} (extra)`;

      setWrongCounts(current => ({
        ...current,
        [wrongCode]: (current[wrongCode] || 0) + 1
      }));

      showMessage(
        `Wrong quantity: ${code} is fully scanned across all selected requests.`,
        "wrong"
      );

      return;
    }

    const nextCount =
      (scanned[entry.key] || 0) + 1;

    const nextScanned = {
      ...scanned,
      [entry.key]: nextCount
    };

    setScanned(nextScanned);

    const nextComplete =
      entries.length > 0 &&
      entries.every(
        candidate =>
          (nextScanned[candidate.key] || 0) ===
          candidate.required
      );

    showMessage(
      nextComplete
        ? "All selected requests are fully matched."
        : `${code}: ${nextCount} / ${entry.required} scanned (${entry.requestLabel}).`,
      "correct"
    );
  };

  const resetScanner = () => {
    setScanned({});
    setWrongCounts({});

    showMessage("All scan counts have been reset.");

    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!loading && details.length) {
      inputRef.current?.focus();
    }
  }, [loading, details]);

  if (loading) {
    return (
      <main className="request-detail-page">
        <div className="request-detail-message">
          Loading selected stock requests...
        </div>
      </main>
    );
  }

  if (!details.length) {
    return (
      <main className="request-detail-page">
        <button
          className="request-back-button"
          onClick={onBack}
        >
          ← Back to Stock Requests
        </button>

        <div className="request-detail-message request-detail-error">
          {error || "No stock requests found."}
        </div>
      </main>
    );
  }
  const printUrls = details
    .filter(request => request.detail)
    .map(request => ({
      label: request.label,
      url: `https://ssegroup.com.my/stockrequests/${encodeURIComponent(
        request.realId
      )}/print?sortkey=product_code&sortorder=1`
    }));

  return (
    <main className="request-detail-page">

      <button
        className="request-back-button"
        onClick={onBack}
      >
        ← Back to Stock Requests
      </button>

      <h1>Combined Stock Request Scanner</h1>

      <section className="request-detail-summary">
        <div>
          <span>Branch</span>
          <strong>{branch || "Selected Branch"}</strong>
        </div>

        <div>
          <span>Direction</span>
          <strong>
            {direction
              ? direction.charAt(0).toUpperCase() +
                direction.slice(1)
              : "Both"}
          </strong>
        </div>

        <div>
          <span>Status</span>
          <strong className="request-detail-status">
            {status || "Selected Requests"}
          </strong>
        </div>

        <div>
          <span>Total Requests</span>
          <strong>{details.length}</strong>
        </div>

        <div>
          <span>Total Products</span>
          <strong>{entries.length}</strong>
        </div>

        <div>
          <span>Overall Progress</span>
          <strong>
            {scannedTotal} / {requiredTotal}
          </strong>
        </div>
      </section>

      {error && (
        <div className="request-detail-message request-detail-error">
          {error}
        </div>
      )}

      {/* COMBINED SCANNER */}

      <section className="request-scanner">

        <div className="request-scanner-top">
          <div>
            <h2>Combined Product Scanner</h2>
            <p>
              Scan products from any selected request.
              The scanner checks all requests together.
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
              className="request-scan-submit"
              onClick={() =>
                scanProduct(inputRef.current?.value)
              }
            >
              Check Code
            </button>

            <button
              className="request-scan-reset"
              onClick={resetScanner}
            >
              Reset
            </button>
          </div>
        </div>

        <div className={`request-scan-message ${message.type}`}>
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

        {complete && (
          <div className="request-scan-message correct">
            All selected requests are completely matched!
          </div>
        )}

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

      {/* INDIVIDUAL REQUEST SECTIONS */}

      <h2>Individual Stock Requests</h2>

      {details.map(request => {
        const requestEntries = entries.filter(
          entry => entry.requestKey === request.key
        );

        const requestRequired = requestEntries.reduce(
          (total, entry) => total + entry.required,
          0
        );

        const requestScanned = requestEntries.reduce(
          (total, entry) =>
            total + (scanned[entry.key] || 0),
          0
        );

        return (
          <section
            className="request-detail-table-wrap"
            key={request.key}
            style={{ marginBottom: "20px" }}
          >

            <div style={{ padding: "16px" }}>
              <h2 style={{ margin: "0 0 8px" }}>
                {request.label}
              </h2>

              {request.detail && (
                <>
                  <p>
                    <strong>Real Request ID:</strong>{" "}
                    {request.realId}
                  </p>

                  <p>
                    <strong>Request Code:</strong>{" "}
                    {request.detail.request_code ||
                      request.label}
                  </p>

                  <p>
                    <strong>Branch:</strong>{" "}
                    {request.detail.request_branch_name || "-"}
                    {" → "}
                    {request.detail.request_from_branch_name || "-"}
                  </p>

                  <p>
                    <strong>Status:</strong>{" "}
                    {request.detail.request_status || "-"}
                  </p>
                </>
              )}

              {request.error && (
                <div className="request-detail-message request-detail-error">
                  {request.error}
                </div>
              )}

              <p>
                <strong>Scan Progress:</strong>{" "}
                {requestScanned} / {requestRequired}
              </p>
            </div>

            {request.detail && (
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
                        scanned[entry.key] || 0;

                      const matched =
                        count === entry.required;

                      return (
                        <tr key={entry.key}>
                          <td>{entry.index + 1}</td>

                          <td>{entry.code}</td>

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
            )}

            {request.detail && (
              <div className="request-print-actions">
                <a
                  className="request-print-button"
                  href={`https://ssegroup.com.my/stockrequests/${encodeURIComponent(
                    request.realId
                  )}/print?sortkey=product_code&sortorder=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Print {request.label}
                </a>
              </div>
            )}

          </section>
        );
      })}

      {/* PRINT ALL */}

      <footer className="request-print-actions">
        {printUrls.length > 0 && (
          <button
            type="button"
            className="request-print-button"
            onClick={() => {
              printUrls.forEach(item => {
                window.open(
                  item.url,
                  "_blank",
                  "noopener,noreferrer"
                );
              });
            }}
          >
            Print All Requests ({printUrls.length})
          </button>
        )}
      </footer>

    </main>
  );
}
