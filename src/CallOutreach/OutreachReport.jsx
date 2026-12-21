// Release V8 · Call Outreach (2026-12-17): "Outreach report", for the ViewReport permission.
// Cards (not assigned, waiting, to call, call back, not interested, not reachable, leads,
// conversion), then By person / By batch, then why customers were not interested and which
// competitors they booked with. Your team only, or all staff with the ViewAll permission.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Maximize2, Minimize2, RefreshCw, X } from "lucide-react";
import { useGetSessionUser } from "../SessionContext";
import { getOutreachBatchList, getOutreachReportSummary, stopBatchHandout, takeBackAllOpenContacts } from "../api/callOutreachApi";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import useConfirmBox from "./useConfirmBox";
import {
  REPORT_ROUTE,
  conversion,
  isoDay,
  reportRanges,
  takeBackAllText,
  toBars,
} from "./callOutreachWork";
import WaitOverlay from "./WaitOverlay";
import { BatchTable, PersonTable } from "./ReportTables";
import "./CallOutreach.css";

export default function OutreachReport() {
  const { user } = useGetSessionUser();
  const token = user?.token;
  const today = isoDay();
  const ranges = useMemo(() => reportRanges(today), [today]);

  const [rangeValue, setRangeValue] = useState("all");
  const [view, setView] = useState("batch"); // Release V8 (2026-12-19): By batch first
  const [gridFull, setGridFull] = useState(false);
  useEffect(() => {
    if (!gridFull) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setGridFull(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [gridFull]);
  const [report, setReport] = useState(null);
  const [batches, setBatches] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const range = ranges.find((item) => item.value === rangeValue) || ranges[0];
  const filters = useMemo(() => ({ from: range.from, to: range.to }), [range]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    Promise.all([
      getOutreachReportSummary(filters, token, controller.signal),
      getOutreachBatchList({ from: filters.from, to: filters.to }, token, controller.signal),
    ])
      .then(([summary, batchList]) => {
        setReport(summary);
        setBatches(Array.isArray(batchList) ? batchList : []);
      })
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [token, filters, reloadKey]);

  const { showMessage } = useMessageBox();
  const { confirm, confirmBox } = useConfirmBox();

  const stop = async (batch) => {
    if (!(await confirm(`Stop handing out "${batch.batchName || `Batch ${batch.batchId}`}"? The ${batch.waiting} contacts not given yet go back to Not assigned. Contacts already given stay with the staff.`))) return;
    try {
      const result = await stopBatchHandout(batch.batchId, token);
      setMessage(result.message);
      setReloadKey((key) => key + 1);
    } catch (stopError) {
      setError(stopError.message);
    }
  };

  // Every open contact of one batch, or everything one person still has to call. Only contacts from
  // batches the viewer assigned can be taken back: say so before doing anything.
  const takeBackAll = async (target, name, count, rights) => {
    const { canTake, text } = takeBackAllText({ name, total: count, isBatch: !!target.batchId, ...rights });
    if (!canTake) {
      showMessage(text, MESSAGE_TYPES.INFO);
      return;
    }
    if (!(await confirm(text))) return;
    try {
      const result = await takeBackAllOpenContacts(target, token);
      setMessage(result.message);
      setReloadKey((key) => key + 1);
    } catch (takeError) {
      setError(takeError.message);
    }
  };

  if (!token) {
    return (
      <div className="call-outreach">
        <div className="co-shell"><p className="co-message">Please log in again to open the Outreach report.</p></div>
      </div>
    );
  }

  const s = report?.summary;
  const people = report?.people || [];
  const reasons = toBars(report?.reasons);
  const rivals = toBars(report?.competitors);
  const notInterestedCount = (report?.reasons || []).reduce((sum, r) => sum + r.count, 0);
  const lostCount = (report?.competitors || []).reduce((sum, r) => sum + r.count, 0);
  const scope = report?.access?.canViewAll ? "All staff." : "Only the batches you assigned.";


  return (
    <div className="call-outreach">
      {confirmBox}
      <div className={`co-shell co-shell-scroll co-report-fit${gridFull ? " is-grid-full" : ""}`}>
        <header className="co-header co-header-row">
          <div className="co-heading">
            <span className="co-brand-icon" aria-hidden="true"><BarChart3 size={20} /></span>
            <div>
              <h1>Outreach report</h1>
              <p>Who has which contacts, how many are called, and how many became leads. {scope}</p>
            </div>
          </div>
          <div className="co-header-side co-report-filters">
            <button type="button" className="co-button-secondary" onClick={() => setReloadKey((key) => key + 1)} disabled={isLoading}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </header>

        {message ? (
          <div className="co-success" role="status">
            <span>{message}</span>
            <button type="button" onClick={() => setMessage("")} aria-label="Dismiss"><X size={16} /></button>
          </div>
        ) : null}
        {error ? <div className="co-error" role="alert">{error}</div> : null}

        {s ? (
          <div className="co-overview">
            <div className="co-cards">
              <Link className="co-card co-tone-slate" to="/CallOutreach/Assign">
                <span>Not assigned yet</span><strong>{s.notAssigned.toLocaleString("en-IN")}<span className="co-card-of"> of {(s.totalContacts || 0).toLocaleString("en-IN")}</span></strong>
                <small className="co-link-text">contacts · Assign →</small>
              </Link>
              <div className="co-card co-tone-indigo"><span>Waiting in batches</span><strong>{s.waiting}</strong><small>given as they finish</small></div>
              <div className="co-card co-tone-blue"><span>To call</span><strong>{s.toCall}</strong><small className={s.overdue ? "co-warn-text" : undefined}>{s.overdue ? `${s.overdue} overdue` : "none overdue"}</small></div>
              <div className="co-card co-tone-teal"><span>Conversion</span><strong>{conversion(s.leads, s.called)}</strong><small>{s.leads} of {s.called} called</small></div>
            </div>
            <CallResults s={s} filters={filters} />
          </div>
        ) : null}

        <section className="co-panel">
          <div className="co-panel-bar">
            <div className="co-view-toggle" role="group" aria-label="Show by">
              <button type="button" aria-pressed={view === "batch"} className={view === "batch" ? "is-on" : undefined} onClick={() => setView("batch")}>By batch</button>
              <button type="button" aria-pressed={view === "person"} className={view === "person" ? "is-on" : undefined} onClick={() => setView("person")}>By person</button>
            </div>
            <label className="co-inline-filter" title="Counts the contacts assigned in this period (cards and both tables)">
              <span>Assigned in</span>
              <select value={rangeValue} onChange={(event) => setRangeValue(event.target.value)}>
                {ranges.map((item) => <option key={item.value} value={item.value}>{item.value === "all" ? "Any time" : item.label}</option>)}
              </select>
            </label>
            <span className="co-sub">
              {view === "person" ? "Click a name to see their contacts, take back or move them." : "One row for each time someone pressed Assign. Click a name to see its contacts."}
            </span>
            {/* 2026-12-21: like the dashboard buckets — the grid takes the whole page, Esc or the button brings the rest back */}
            <button type="button" className="co-expand-button" onClick={() => setGridFull((full) => !full)}
              title={gridFull ? "Collapse (Esc)" : "Expand the grid to full view"} aria-pressed={gridFull}>
              {gridFull ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{gridFull ? "Collapse" : "Expand"}</span>
            </button>
          </div>

          {view === "person" ? (
            <PersonTable people={people} loaded={!!report} canManage={!!report?.access?.canManage} onTakeBackAll={takeBackAll} />
          ) : (
            <>
              <BatchTable batches={batches} canManage={!!report?.access?.canManage} onStop={stop} onTakeBackAll={takeBackAll} loaded={!!batches} />
              <div className="co-footnote co-explain co-explain-strip">
                <p>
                  <strong>Handing out</strong> applies only to batches shared “in batches of N”: each person gets N contacts, and
                  gets the next N when they finish. Contacts still waiting their turn are <em>Not given yet</em>.
                </p>
                <p>
                  <strong>Stop</strong> stops the handing out. The contacts <em>not given yet</em> go back to Not assigned.
                  Contacts the staff already have <em>stay with them</em>, and they keep calling them.
                </p>
                <p>
                  <strong>Take back all</strong> empties the batch. <em>Every</em> open contact goes back to Not assigned: the
                  ones not given yet <em>and</em> the ones on the staff's To call lists. Calls already made stay in the history.
                </p>
                <p className="co-sub co-explain-short">In short: Stop = no more new contacts for the staff. Take back all = the staff stop calling this batch too.</p>
              </div>
            </>
          )}
        </section>

        <div className="co-bars-grid">
          <section className="co-panel co-bars">
            <h2>Why not interested <span className="co-sub">{notInterestedCount} contacts · reasons from Reason Master</span></h2>
            {reasons.length ? reasons.map((item) => (
              <div className="co-bar-row" key={item.name}>
                <span>{item.name}</span>
                <div className="co-bar"><div style={{ width: item.width }} /></div>
                <strong>{item.count}</strong>
              </div>
            )) : <p className="co-sub">No “not interested” calls yet.</p>}
          </section>
          <section className="co-panel co-bars is-rival">
            <h2>Lost to competitors <span className="co-sub">{lostCount} said they booked elsewhere</span></h2>
            {rivals.length ? rivals.map((item) => (
              <div className="co-bar-row" key={item.name}>
                <span>{item.name}</span>
                <div className="co-bar"><div style={{ width: item.width }} /></div>
                <strong>{item.count}</strong>
              </div>
            )) : <p className="co-sub">No competitor named yet. Add names in Master Settings › Competitors.</p>}
          </section>
        </div>
        <WaitOverlay visible={isLoading} label="Loading the report..." />
      </div>
    </div>
  );
}

// Release V8 (2026-12-19): what the calls ended in, as solid horizontal bars, so a manager sees it at a glance
function CallResults({ s, filters }) {
  const results = [
    { key: "lead", label: "Leads created", value: s.leads, tone: "green", note: s.leadsByCategory },
    { key: "callback", label: "Call back", value: s.callback, tone: "amber", note: s.callbackDue ? `${s.callbackDue} due today` : "" },
    { key: "no", label: "Not interested", value: s.notInterested, tone: "rose" },
    { key: "nr", label: "Not reachable", value: s.notReached, tone: "stone", note: "could not reach limit" },
    { key: "attempts", label: "Attempts used up", value: s.attemptsUsedUp || 0, tone: "orange", note: "call attempt limit" },
  ];
  // Clicking a bar lists those contacts across all staff and batches, for the same period
  const listLink = (key) => {
    const query = new URLSearchParams({ result: key });
    if (filters?.from) query.set("from", filters.from);
    if (filters?.to) query.set("to", filters.to);
    return `${REPORT_ROUTE}/Results?${query.toString()}`;
  };
  const biggest = Math.max(1, ...results.map((r) => r.value || 0));
  const total = results.reduce((n, r) => n + (r.value || 0), 0);
  return (
    <section className="co-results" aria-label="Call results">
      <h2>
        Call results <span className="co-sub">{total} contact{total === 1 ? "" : "s"} · click a bar to see them</span>
        <Link className="co-results-all" to={listLink("all")}>All contacts →</Link>
      </h2>
      {results.map((r) => (
        <Link key={r.label} to={listLink(r.key)} className={`co-result co-tone-${r.tone}`}
          title={`${r.note ? `${r.note} · ` : ""}see these contacts, and give them to someone`}>
          <span className="co-result-label">{r.label}</span>
          <span className="co-result-track"><span style={{ width: `${Math.round(((r.value || 0) / biggest) * 100)}%` }} /></span>
          <strong>{r.value || 0}</strong>
          <span className="co-result-pct">{total ? `${Math.round(((r.value || 0) / total) * 100)}%` : "–"}</span>
        </Link>
      ))}
    </section>
  );
}
