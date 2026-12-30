
import { useEffect, useState } from "react";
import axios from "axios";
import "./StockRequestPage.css";

const STATUSES = ["New", "Approved", "Closed"];
const BRANCHES = ["Melaka", "Klang", "Low Yat"];

const emptySections = () =>
  Object.fromEntries(
    STATUSES.map(status => [
      status,
      {
        items: [],
        loading: true,
        error: "",
        dateStart: "",
        dateEnd: ""
      }
    ])
  );

const normalizeBranch = value =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const normalizeRow = (row, index) => {
  if (!Array.isArray(row)) return null;

  const recordId =
    String(row[8] || "").match(
      /getRecord\(\s*["']?(\d+)/i
    )?.[1] || "";

  const id = recordId || `${row[1] || "request"}-${index}`;

  return {
    id,
    recordId,
    number: String(row[1] || "-"),
    status: String(row[2] || "-"),
    remark: String(row[3] || "-"),
    fromBranch: String(row[4] || "-"),
    toBranch: String(row[5] || "-"),
    requestedBy: String(row[6] || "-"),
    date: String(row[7] || "-")
  };
};

const getDirection = item => {
  const from = normalizeBranch(item.fromBranch);
  const to = normalizeBranch(item.toBranch);
  const branches = BRANCHES.map(normalizeBranch);

  if (from === "southcity" && branches.includes(to)) {
    return "send";
  }

  if (to === "southcity" && branches.includes(from)) {
    return "receive";
  }

  return "other";
};

const getBranch = (item, direction = getDirection(item)) => {
  const routeBranch =
    direction === "send"
      ? item.toBranch
      : direction === "receive"
        ? item.fromBranch
        : "";

  const match = BRANCHES.find(
    branch =>
      normalizeBranch(branch) === normalizeBranch(routeBranch)
  );

  if (match) return match;

  return (
    BRANCHES.find(branch =>
      [item.fromBranch, item.toBranch].some(
        value => normalizeBranch(value) === normalizeBranch(branch)
      )
    ) || ""
  );
};

const getBranchClass = branch =>
  `branch-${
    normalizeBranch(branch) === "lowyat"
      ? "low-yat"
      : normalizeBranch(branch)
  }`;

const isAiForecast = item =>
  /^ai\s+forecast\s+batch\b/i.test(item.remark.trim());

const isPassTo = item =>
  /^pass\s+to\b/i.test(item.remark.trim());

const formatDate = value => {
  const match = String(value || "").match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : value;
};

// Generate navigation using ALL real record IDs.
// Example: 123,456,789
const getRequestIds = items =>
  [...new Set(
    items
      .map(item => String(item.recordId || "").trim())
      .filter(id => /^\d+$/.test(id))
  )];

function StockRequestGroup({
  title,
  subtitle,
  items,
  branch = "",
  onSelect
}) {
  const requestIds = getRequestIds(items);
  const available = requestIds.length > 0;

  return (
    <button
      type="button"
      className={`stock-request-group${branch ? ` ${getBranchClass(branch)}` : ""}`}
      disabled={!available}
      onClick={() => onSelect(requestIds)}
    >
      <div className="stock-request-group-header">
        <div>
          <h3>{title}</h3>
          <small>{subtitle}</small>
        </div>

        <span>{requestIds.length}</span>
      </div>

      <div className="stock-request-group-action">
        {available
          ? `Open ${requestIds.length} requests →`
          : "No available requests"}
      </div>
    </button>
  );
}

function StockRequestDirection({
  direction,
  groups,
  onSelect
}) {
  const send = direction === "send";

  const count = Object.values(groups).reduce(
    (total, items) => total + getRequestIds(items).length,
    0
  );

  return (
    <section className={`stock-request-direction ${direction}`}>
      <div className="stock-request-direction-header">
        <div>
          <h3>{send ? "Send" : "Receive"}</h3>
          <small>
            {send
              ? "South City → branches"
              : "Branches → South City"}
          </small>
        </div>

        <span>{count}</span>
      </div>

      <div className="stock-request-direction-body">
        {BRANCHES.map(branch => (
          <StockRequestGroup
            key={branch}
            title={branch}
            subtitle={
              send
                ? `South City → ${branch}`
                : `${branch} → South City`
            }
            items={groups[branch] || []}
            branch={branch}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}



export default function StockRequestPage({
  apiBaseUrl,
  onBack,
  navigate
}) {
  const [sections, setSections] = useState(emptySections);
  const [showAiForecast, setShowAiForecast] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    setSections(emptySections());

    const load = async () => {
      await Promise.all(
        STATUSES.map(async status => {
          try {
            const response = await axios.post(
              `${apiBaseUrl}/stock-requests`,
              {
                status,
                length: 1000
              }
            );

            const rows = Array.isArray(response.data?.data)
              ? response.data.data
              : [];

            const items = rows
              .map(normalizeRow)
              .filter(
                item =>
                  item &&
                  item.status.toLowerCase() === status.toLowerCase()
              );

            if (active) {
              setSections(current => ({
                ...current,
                [status]: {
                  items,
                  loading: false,
                  error: "",
                  dateStart: String(
                    response.data?.date_start || ""
                  ),
                  dateEnd: String(
                    response.data?.date_end || ""
                  )
                }
              }));
            }
          } catch (error) {
            const message =
              error.response?.data?.error ||
              error.message ||
              `Unable to load ${status.toLowerCase()} requests.`;

            if (active) {
              setSections(current => ({
                ...current,
                [status]: {
                  items: [],
                  loading: false,
                  error: message,
                  dateStart: "",
                  dateEnd: ""
                }
              }));
            }
          }
        })
      );
    };

    load();

    return () => {
      active = false;
    };
  }, [apiBaseUrl, reloadKey]);

  const loading = STATUSES.some(
    status => sections[status].loading
  );

  const hiddenAiCount = sections.New.items.filter(
    isAiForecast
  ).length;

  const visibleNewItems = showAiForecast
    ? sections.New.items
    : sections.New.items.filter(item => !isAiForecast(item));

  const groupBranches = (items, direction) =>
    Object.fromEntries(
      BRANCHES.map(branch => [
        branch,
        items.filter(
          item =>
            getDirection(item) === direction &&
            getBranch(item, direction) === branch
        )
      ])
    );

  const newGroups = {
    send: groupBranches(visibleNewItems, "send"),
    receive: groupBranches(visibleNewItems, "receive")
  };

  const approvedGroups = {
    send: groupBranches(sections.Approved.items, "send"),
    receive: groupBranches(sections.Approved.items, "receive")
  };

  const newOther = visibleNewItems.filter(
    item => getDirection(item) === "other"
  );

  const approvedOther = sections.Approved.items.filter(
    item => getDirection(item) === "other"
  );

  const closedGroups = groupBranches(
    sections.Closed.items,
    "receive"
  );

  const approvedCount = sections.Approved.items.length;

  const closedCount = Object.values(closedGroups).reduce(
    (total, items) => total + getRequestIds(items).length,
    0
  );

  const newCount = visibleNewItems.length;

  const renderState = (section, content) => {
    if (section.loading) {
      return (
        <div className="stock-request-message">
          Loading requests...
        </div>
      );
    }

    if (section.error) {
      return (
        <div className="stock-request-message stock-request-error">
          {section.error}
        </div>
      );
    }

    return content;
  };

  const closedRange =
    sections.Closed.dateStart && sections.Closed.dateEnd
      ? `${formatDate(sections.Closed.dateStart)} – ${formatDate(
          sections.Closed.dateEnd
        )}`
      : "Previous Sunday – this Saturday";

  // Clicking a branch passes ALL its real request IDs.
  // Example: /stockrequests/123,456,789
  const openCombinedRequests = requestIds => {
    if (!requestIds.length) return;

    navigate(
      `/stockrequests/${requestIds.join(",")}`
    );
  };

  return (
    <div className="stock-request-page">

      <header className="stock-request-topbar">
        <button
          type="button"
          className="stock-request-button"
          onClick={onBack}
        >
          Back
        </button>

        <div>
          <h1>Stock Requests</h1>
          <p>
            Select a branch to scan all its stock requests together.
          </p>

          <div
            className="stock-request-legend"
            aria-label="Branch colours"
          >
            {BRANCHES.map(branch => (
              <span
                key={branch}
                className={getBranchClass(branch)}
              >
                <i />
                {branch}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="stock-request-button refresh"
          disabled={loading}
          onClick={() => setReloadKey(value => value + 1)}
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </header>

      <main className="stock-request-layout">

        {/* NEW */}
        <section className="stock-request-board new">
          <div className="stock-request-board-header">
            <div>
              <h2>New</h2>
              <small>Send and Receive</small>
            </div>

            <span className="stock-request-count">
              {sections.New.loading ? "..." : newCount}
            </span>
          </div>

          {renderState(
            sections.New,
            <div className="stock-request-board-body">

              <label className="stock-request-toggle">
                <input
                  type="checkbox"
                  checked={showAiForecast}
                  onChange={event =>
                    setShowAiForecast(event.target.checked)
                  }
                />
                Show AI Forecast batch ({hiddenAiCount})
              </label>

              <StockRequestDirection
                direction="send"
                groups={newGroups.send}
                onSelect={openCombinedRequests}
              />

              <StockRequestDirection
                direction="receive"
                groups={newGroups.receive}
                onSelect={openCombinedRequests}
              />

              {newOther.length > 0 && (
                <StockRequestGroup
                  title="Other"
                  subtitle="Other branch routes"
                  items={newOther}
                  onSelect={openCombinedRequests}
                />
              )}

            </div>
          )}
        </section>

        {/* APPROVED */}
        <section className="stock-request-board approved">
          <div className="stock-request-board-header">
            <div>
              <h2>Approved</h2>
              <small>Send and Receive</small>
            </div>

            <span className="stock-request-count">
              {sections.Approved.loading ? "..." : approvedCount}
            </span>
          </div>

          {renderState(
            sections.Approved,
            <div className="stock-request-board-body">

              <StockRequestDirection
                direction="send"
                groups={approvedGroups.send}
                onSelect={openCombinedRequests}
              />

              <StockRequestDirection
                direction="receive"
                groups={approvedGroups.receive}
                onSelect={openCombinedRequests}
              />

              {approvedOther.length > 0 && (
                <StockRequestGroup
                  title="Other"
                  subtitle="Other branch routes"
                  items={approvedOther}
                  onSelect={openCombinedRequests}
                />
              )}

            </div>
          )}
        </section>

        {/* CLOSED */}
        <section className="stock-request-board closed">
          <div className="stock-request-board-header">
            <div>
              <h2>Closed</h2>
              <small>{closedRange}</small>
            </div>

            <span className="stock-request-count">
              {sections.Closed.loading ? "..." : closedCount}
            </span>
          </div>

          {renderState(
            sections.Closed,
            <div className="stock-request-board-body">

              {BRANCHES.map(branch => (
                <StockRequestGroup
                  key={branch}
                  title={branch}
                  subtitle={`${branch} → South City`}
                  items={closedGroups[branch]}
                  branch={branch}
                  onSelect={openCombinedRequests}
                />
              ))}

            </div>
          )}
        </section>

      </main>
    </div>
  );
}
