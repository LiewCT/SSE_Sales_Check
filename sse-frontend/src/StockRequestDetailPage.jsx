
import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "./StockRequestDetailPage.css";

const normalizeScanCode = value =>
  String(value || "").replace(/[\r\n\t]/g, "").trim().toUpperCase();

export default function StockRequestDetailPage({
  apiBaseUrl,
  requestId,
  onBack
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanned, setScanned] = useState({});
  const [wrongCounts, setWrongCounts] = useState({});
  const [message, setMessage] = useState({
    text: "Ready to scan.",
    type: ""
  });

  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;

    const loadDetail = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await axios.get(
          `${apiBaseUrl}/stock-requests/${encodeURIComponent(requestId)}`
        );

        if (!response.data?.status || !response.data?.data) {
          throw new Error("Invalid stock request response.");
        }

        if (active) {
          setDetail(response.data.data);
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.error ||
            err.response?.data?.message ||
            err.message ||
            "Unable to load stock request."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (requestId) {
      loadDetail();
    } else {
      setError("Stock request ID is missing.");
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [apiBaseUrl, requestId]);

  const records = useMemo(
    () => Array.isArray(detail?.records) ? detail.records : [],
    [detail]
  );

  const entries = useMemo(
    () => records.map((record, index) => ({
      index,
      code: normalizeScanCode(record.product_code),
      required: Math.max(0, Number(record.request_qty) || 0)
    })),
    [records]
  );

  const requiredTotal = entries.reduce(
    (total, entry) => total + entry.required,
    0
  );

  const scannedTotal = entries.reduce(
    (total, entry) => total + (scanned[entry.index] || 0),
    0
  );

  const complete = entries.every(
    entry => (scanned[entry.index] || 0) === entry.required
  );

  const showMessage = (text, type = "") => {
    setMessage({ text, type });
  };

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

    const matches = entries.filter(entry => entry.code === code);

    if (!matches.length) {
      setWrongCounts(current => ({
        ...current,
        [code]: (current[code] || 0) + 1
      }));

      showMessage(`Wrong code: ${code} is not in this request.`, "wrong");
      return;
    }

    const entry = matches.find(
      candidate => (scanned[candidate.index] || 0) < candidate.required
    );

    if (!entry) {
      const wrongCode = `${code} (extra)`;

      setWrongCounts(current => ({
        ...current,
        [wrongCode]: (current[wrongCode] || 0) + 1
      }));

      showMessage(`Wrong quantity: ${code} is already fully scanned.`, "wrong");
      return;
    }

    const nextCount = (scanned[entry.index] || 0) + 1;

    const nextScanned = {
      ...scanned,
      [entry.index]: nextCount
    };

    setScanned(nextScanned);

    const nextComplete = entries.every(
      candidate =>
        (nextScanned[candidate.index] || 0) === candidate.required
    );

    showMessage(
      nextComplete
        ? "All product codes and quantities match."
        : `${code}: ${nextCount} / ${entry.required} scanned.`,
      "correct"
    );
  };

  const resetScanner = () => {
    setScanned({});
    setWrongCounts({});
    showMessage("Scan counts reset.");

    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!detail) return;

    inputRef.current?.focus();
  }, [detail]);

  if (loading) {
    return (
      <main className="request-detail-page">
        <div className="request-detail-message">
          Loading request...
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="request-detail-page">
        <button className="request-back-button" onClick={onBack}>
          ← Back to Stock Requests
        </button>

        <div className="request-detail-message request-detail-error">
          {error}
        </div>
      </main>
    );
  }

  const printUrl =
    `https://ssegroup.com.my/stockrequests/${encodeURIComponent(requestId)}/print?sortkey=product_code&sortorder=1`;

  return (
    <main className="request-detail-page">

      <button className="request-back-button" onClick={onBack}>
        ← Back to Stock Requests
      </button>

      <h1>Stock Request Details</h1>

      <section className="request-detail-summary">
        <div>
          <span>Request Code</span>
          <strong>{detail.request_code || requestId}</strong>
        </div>

        <div>
          <span>Request Branch → Requested From</span>
          <strong>
            {detail.request_branch_name} → {detail.request_from_branch_name}
          </strong>
        </div>

        <div>
          <span>Request Status</span>
          <strong className="request-detail-status">
            {detail.request_status}
          </strong>
        </div>
      </section>

      <section className="request-scanner">

        <div className="request-scanner-top">
          <div>
            <h2>Scan Products</h2>
            <p>Scan a QR/product code. Enter and Tab are accepted.</p>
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
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault();
                  scanProduct(event.currentTarget.value);
                }
              }}
            />

            <button
              className="request-scan-submit"
              onClick={() => scanProduct(inputRef.current?.value)}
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
          <span>{scannedTotal} / {requiredTotal}</span>

          <div className="request-scan-progress-bar">
            <i
              style={{
                width: `${requiredTotal
                  ? Math.min(100, scannedTotal / requiredTotal * 100)
                  : 100}%`
              }}
            />
          </div>
        </div>

        {Object.keys(wrongCounts).length > 0 && (
          <div className="request-wrong-scans">
            Wrong scans

            <div className="request-wrong-list">
              {Object.entries(wrongCounts).map(([code, count]) => (
                <span key={code}>
                  {code} × {count}
                </span>
              ))}
            </div>
          </div>
        )}

      </section>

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
            {entries.length === 0 ? (
              <tr>
                <td colSpan="6">No products found.</td>
              </tr>
            ) : (
              entries.map(entry => {
                const count = scanned[entry.index] || 0;
                const matched = count === entry.required;

                return (
                  <tr key={entry.index}>
                    <td>{entry.index + 1}</td>
                    <td>{entry.code}</td>
                    <td>
                      {records[entry.index].product_description ||
                        records[entry.index].product_name}
                    </td>
                    <td>{entry.required}</td>
                    <td className="scan-count">
                      {count} / {entry.required}
                    </td>
                    <td className="scan-result">
                      <span className={
                        matched ? "matched" : count > 0 ? "counting" : "pending"
                      }>
                        {matched ? "Matched" : count > 0 ? "Counting" : "Pending"}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <footer className="request-print-actions">
        <a
          className="request-print-button"
          href={printUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Print A4
        </a>
      </footer>

    </main>
  );
}
