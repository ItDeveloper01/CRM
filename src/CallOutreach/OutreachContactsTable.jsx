// Release V8 · Call Outreach (2026-12-17): contacts of one batch or one staff member, with what
// they said. With the ManageAssignments permission, tick contacts to:
//   Take back  - open contacts go back to Not assigned (calls stay in the history)
//   Give to…   - open contacts move, and closed ones (not interested, not reachable, attempts used up)
//                reopen, onto someone else's To call list, with a new call-by date (Release V8, 2026-12-19)
//   Reopen     - not interested / not reachable go back to the same person's To call list, counts reset
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightLeft, RotateCcw, Undo2 } from "lucide-react";
import GiveContactsDialog from "./GiveContactsDialog";
import ManagerNote from "./ManagerNote";
import { giveContactsToStaff, reopenClosedContacts, takeBackAssignedContacts } from "../api/callOutreachApi";
import { formatPhone } from "./callOutreachHelpers";
import { CONTACT_TYPES, REPORT_ROUTE, STATES, attemptsText, isoDay, shortDay, shortDayTime } from "./callOutreachWork";
import { SortFilterHeader } from "../Dashboard/DashboardCommonComponents/BucketCard";
import useTableFilters from "./useTableFilters";
import CallHistory from "./CallHistory";
import WaitOverlay from "./WaitOverlay";
import useConfirmBox from "./useConfirmBox";

const OPEN = new Set(["todo", "callback", "waiting"]);
// "Still open" = given to someone; contacts not given yet (a batch handed out in batches of N) have their own chip
const GIVEN_OPEN = new Set(["todo", "callback"]);

// Header filters and sorting, like the report's tables (Release V8, 2026-12-19)
const CONTACT_COLUMNS = {
  contact: { value: (c) => `${c.name || ""} ${c.mobileNo || ""}`.trim(), type: "text" },
  staff: { value: (c) => c.assignedToName || (c.state === "waiting" ? "Not given yet" : c.assignedTo || ""), type: "select" },
  batch: { value: (c) => c.batchName || "", type: "select" },
  result: { value: (c) => (STATES[c.state] || STATES.todo).label, type: "select" },
  said: { value: (c) => [c.lastReply, c.reason, c.competitor].filter(Boolean).join(" "), type: "text" },
  attempts: { value: (c) => (c.attempts || 0) + (c.tries || 0), type: "number" },
  callBy: { value: (c) => (c.dueOn ? String(c.dueOn).slice(0, 10) : "9999"), type: "number" },
  note: { value: (c) => c.note || "", type: "text" },
  lastCall: { value: (c) => c.lastCallAt || "", type: "number" },
};
const REOPENABLE = new Set(["no", "nr", "attempts"]);

export default function OutreachContactsTable({
  token, contacts, team, canManage, showStaff, showBoth = false, initialFilter = "open", hint, batch, onChanged, onError,
}) {
  // On a batch page: who is already in the batch (Give to marks them, and asks about the others)
  const members = useMemo(() => new Set(String(batch?.memberIds || "").toLowerCase().split(",").filter(Boolean)), [batch]);
  const [giving, setGiving] = useState(false);
  const today = isoDay();
  const [picked, setPicked] = useState(() => new Set());
  const [dueOn, setDueOn] = useState("");
  const [busy, setBusy] = useState(false);
  // Opens on what is left to call; finished contacts (lead created, not interested…) are under their chips
  const [filter, setFilter] = useState(initialFilter);

  const counts = useMemo(() => {
    const result = { all: contacts.length, open: 0, callback: 0, waiting: 0, lead: 0, no: 0, nr: 0, attempts: 0 };
    contacts.forEach((c) => {
      if (GIVEN_OPEN.has(c.state)) result.open += 1;
      if (result[c.state] !== undefined) result[c.state] += 1;
    });
    return result;
  }, [contacts]);

  const chipRows = useMemo(
    () => contacts.filter((c) => filter === "all" || (filter === "open" ? GIVEN_OPEN.has(c.state) : c.state === filter)),
    [contacts, filter]);
  const table = useTableFilters(chipRows, CONTACT_COLUMNS);
  const shown = table.shown;
  const pickedRows = contacts.filter((c) => picked.has(c.assignmentId));
  const openPicked = pickedRows.filter((c) => OPEN.has(c.state));
  const closedPicked = pickedRows.filter((c) => REOPENABLE.has(c.state));
  const givable = [...openPicked, ...closedPicked];
  // Only the person who made the batch may change its contacts (c.canChange comes from the API)
  const canPick = (c) => canManage && c.canChange && (OPEN.has(c.state) || REOPENABLE.has(c.state));
  // Why a row cannot be ticked, shown on hover over its greyed-out tick box
  const whyNoTick = (c) => {
    if (!c.canChange) return `Assigned by ${c.assignedByName || c.assignedBy}: only they or someone above them can take back, move or reopen it`;
    if (c.state === "lead") return "Lead created: this one is finished, so there is nothing to take back or reopen";
    if (c.state === "withdrawn") return "Already taken back";
    return "";
  };

  const toggle = (id) => setPicked((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const pickable = shown.filter(canPick);
  const allPicked = pickable.length > 0 && pickable.every((c) => picked.has(c.assignmentId));
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(pickable.map((c) => c.assignmentId)));

  const { confirm, confirmBox } = useConfirmBox();
  const run = async (action, body, confirmText) => {
    if (confirmText && !(await confirm(confirmText))) return;
    setBusy(true);
    try {
      const result = await action(body, token);
      setPicked(new Set());
      setGiving(false);
      onChanged(result.message);
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const ids = (rows) => rows.map((c) => c.assignmentId);
  const giveTo = async (body) => {
    if (body.assignmentIds.length > 20 && !(await confirm(`Give ${body.assignmentIds.length} contacts as shown in the table?`))) return;
    run(giveContactsToStaff, body);
  };

  return (
    <>
      <WaitOverlay visible={busy} label="Saving..." />
      {confirmBox}
      {giving && givable.length ? (
        <GiveContactsDialog ticked={givable} team={team} batch={batch} members={members} busy={busy}
          onSave={giveTo} onClose={() => setGiving(false)} />
      ) : null}
      {canManage ? (
        <p className="co-hint co-list-hint">
          {hint || <>Shows what is left to call. Finished contacts are kept as a record under their chips. Tick contacts to
          give them to someone else: Not interested, Not reachable and Attempts used up start again with fresh counts. Lead created
          is final, and any further calls happen on the lead itself.</>}
        </p>
      ) : null}
      <div className="co-panel-bar">
        <div className="co-chips">
          {[["all", "All"], ["open", "Still open"], ["callback", "Call back"], ["waiting", "Not given yet"], ["lead", "Lead created"], ["no", "Not interested"], ["nr", "Not reachable"], ["attempts", "Attempts used up"]]
            .filter(([value]) => value !== "waiting" || counts.waiting > 0 || filter === "waiting").map(([value, label]) => (
            <button key={value} type="button" aria-pressed={filter === value}
              className={`co-chip${filter === value ? " is-on" : ""}${value === "waiting" ? " co-chip-waiting" : ""}`} onClick={() => setFilter(value)}
              title={value === "waiting" ? "In this batch but not given to anyone yet: handed out as callers finish" : undefined}>
              {label} <span className="co-chip-count">{counts[value]}</span>
            </button>
          ))}
        </div>
      </div>

      {canManage && pickedRows.length ? (
        <div className="co-results-bar co-selection-bar co-manage-bar" aria-live="polite">
          <strong>{pickedRows.length} ticked</strong>
          <button type="button" className="co-button-secondary" disabled={busy || openPicked.length === 0}
            title="Open contacts go back to Not assigned"
            onClick={() => run(takeBackAssignedContacts, { assignmentIds: ids(openPicked) },
              `Take back ${openPicked.length} open contact${openPicked.length === 1 ? "" : "s"}? They go back to Not assigned; their calls stay in the history.`)}>
            <Undo2 size={15} /> Take back {openPicked.length ? `(${openPicked.length})` : ""}
          </button>
          <button type="button" className="co-button-primary co-button-small" disabled={busy || givable.length === 0}
            title="See a table of who has how many, then give them to one person, split equally, or your own numbers"
            onClick={() => setGiving(true)}>
            <ArrowRightLeft size={15} /> Give to… {givable.length ? `(${givable.length})` : ""}
          </button>
          <span className="co-move">
            <input type="date" value={dueOn} min={today} onChange={(event) => setDueOn(event.target.value)}
              aria-label="Call-by date for Reopen (optional)" title="Call-by date for Reopen (optional)" disabled={closedPicked.length === 0} />
          </span>
          <button type="button" className="co-button-secondary" disabled={busy || closedPicked.length === 0}
            title="Not interested / not reachable / attempts used up go back to the same person's To call list, both counts reset"
            onClick={() => run(reopenClosedContacts, { assignmentIds: ids(closedPicked), dueOn: dueOn || undefined })}>
            <RotateCcw size={15} /> Reopen {closedPicked.length ? `(${closedPicked.length})` : ""}
          </button>
          <button type="button" className="co-text-button is-quiet" onClick={() => setPicked(new Set())}>Clear</button>
        </div>
      ) : null}

      <div className="co-table-box">
        {table.activeCount ? (
          <div className="co-table-filter-note">
            Showing {shown.length} of {chipRows.length} ·{" "}
            <button type="button" className="co-text-button" onClick={table.clearAll}>Clear filters</button>
          </div>
        ) : null}
        <table className="co-table co-sort-table co-capsule-table">
          <thead>
            <tr>
              {canManage ? (
                <th scope="col" className="co-check-cell">
                  <input type="checkbox" checked={allPicked} onChange={toggleAll} aria-label="Tick all that can be changed" disabled={pickable.length === 0} />
                </th>
              ) : null}
              <th scope="col" className="co-serial">#</th>
              <th scope="col" style={{ width: "22%" }}><SortFilterHeader {...table.header("contact", "Contact")} /></th>
              {showStaff || showBoth ? <th scope="col"><SortFilterHeader {...table.header("staff", "Staff")} /></th> : null}
              {!showStaff || showBoth ? <th scope="col"><SortFilterHeader {...table.header("batch", "Batch")} /></th> : null}
              <th scope="col"><SortFilterHeader {...table.header("result", "Result")} /></th>
              <th scope="col" style={{ width: "30%" }}><SortFilterHeader {...table.header("said", "What they said")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("attempts", "Attempts")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("callBy", "Call by")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("note", "Manager's note")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("lastCall", "Last call")} /></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c, index) => {
              const state = STATES[c.state] || STATES.todo;
              const type = CONTACT_TYPES[c.contactType] || CONTACT_TYPES.never;
              const why = [c.reason, c.competitor].filter(Boolean).join(" · ");
              let detail = why;
              if (c.state === "callback" && c.callbackOn) detail = `on ${shortDay(c.callbackOn, today)}`;
              if (c.state === "lead") detail = `${c.resultCategory || ""} · #${c.resultEnquiryId || c.resultLeadId}`;
              if (c.state === "todo" && c.outcome === "Interested") detail = "Interested: lead not saved yet";
              return (
                <tr key={c.assignmentId} className={picked.has(c.assignmentId) ? "is-selected" : undefined}>
                  {canManage ? (
                    <td className="co-check-cell">
                      <input type="checkbox" checked={picked.has(c.assignmentId)} disabled={!canPick(c)} title={canPick(c) ? undefined : whyNoTick(c)}
                        onChange={() => toggle(c.assignmentId)} aria-label={`Tick ${c.name || "contact"}`} />
                    </td>
                  ) : null}
                  <td className="co-serial">{index + 1}.</td>
                  <td className="co-cap-main">
                    <div className="co-name">{c.name || "(no name)"}</div>
                    <div className="co-sub">{formatPhone(c.mobileCountryCode, c.mobileNo)}</div>
                    <span className={`co-pill co-pill-${type.tone} co-pill-small`}>{type.label}</span>
                  </td>
                  {showStaff || showBoth ? <td data-label="Staff">{c.assignedToName || (c.state === "waiting" ? "Not given yet" : c.assignedTo)}</td> : null}
                  {showStaff && !showBoth ? null : (
                    <td data-label="Batch">
                      <Link className="co-row-link" to={`${REPORT_ROUTE}/Batch/${c.batchId}`}>{c.batchName}</Link>
                      <div className="co-sub">by {c.assignedByName || c.assignedBy}</div>
                    </td>
                  )}
                  <td className="co-cap-side">
                    <span className={`co-pill co-pill-${state.tone}`}>{state.label}</span>
                    {detail ? <div className="co-sub co-why">{detail}</div> : null}
                  </td>
                  <td className="co-cap-wide" data-label="What they said"><CallHistory history={c.history} fallback={c.lastReply} showCaller /></td>
                  <td className="co-nowrap" data-label="Attempts"><span className={attemptsText(c).warnMain ? "co-warn-text" : undefined}>{attemptsText(c).main}</span><div className={`co-sub${attemptsText(c).warn ? " co-warn-text" : ""}`}>{attemptsText(c).sub}</div></td>
                  <td className={`co-nowrap${OPEN.has(c.state) && c.dueOn && String(c.dueOn).slice(0, 10) < today ? " co-warn-text" : ""}`} data-label="Call by">
                    {c.dueOn ? shortDay(c.dueOn, today) : <span className="co-sub">Not set</span>}
                  </td>
                  <td className="co-note-cell" data-label="Manager's note"><ManagerNote note={c.note} /></td>
                  <td data-label="Last call">{c.lastCallAt ? shortDayTime(c.lastCallAt, today) : <span className="co-sub">Not called</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 ? (
          <p className="co-empty">
            {table.activeCount && chipRows.length > 0 ? (
              <>No one matches the column filters. <button type="button" className="co-text-button" onClick={table.clearAll}>Clear filters</button></>
            ) : filter === "open" && counts.waiting > 0 ? (
              <>
                Everyone given out has been called. {counts.waiting} {counts.waiting === 1 ? "contact is" : "contacts are"} not given yet.{" "}
                <button type="button" className="co-text-button" onClick={() => setFilter("waiting")}>Show them</button>
              </>
            ) : filter === "open" && contacts.length > 0 ? (
              <>
                Nothing left to call:{" "}
                {(() => {
                  // 2026-12-21: taken back ones are not "finished"; say them apart
                  const back = contacts.filter((c) => c.state === "withdrawn").length;
                  const done = contacts.length - back;
                  const parts = [];
                  if (done) parts.push(`${done} ${done === 1 ? "contact" : "contacts"} finished${counts.lead ? ` (${counts.lead} became ${counts.lead === 1 ? "a lead" : "leads"})` : ""}`);
                  if (back) parts.push(`${back} taken back`);
                  return parts.join(", ");
                })()}.{" "}
                <button type="button" className="co-text-button" onClick={() => setFilter("all")}>Show finished ones</button>
              </>
            ) : "No contacts here."}
          </p>
        ) : null}
      </div>
    </>
  );
}
