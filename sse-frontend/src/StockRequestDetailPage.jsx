
import { useEffect, useState } from "react";
import axios from "axios";

export default function StockRequestDetailPage({
  apiBaseUrl,
  requestId,
  onBack
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
            err.message ||
            "Unable to load stock request."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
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

  return (
    <div style={{ padding: 24 }}>
      <button onClick={onBack}>
        ← Back to Stock Requests
      </button>

      {loading && <p>Loading stock request...</p>}

      {error && (
        <p style={{ color: "red" }}>
          {error}
        </p>
      )}

      {detail && !loading && (
        <div>
          <h2>
            Stock Request: {detail.request_code || requestId}
          </h2>

          <pre>
            {JSON.stringify(detail, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
