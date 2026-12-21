// Release V8 · Call Outreach (2026-12-17): the two tables of the Outreach report, with
// header filters and sorting the same as the dashboard buckets (SortFilterHeader).
//  - By person: Staff (search), Branch (tick list), counts (sort).
//  - By batch: In progress / Completed (nobody left to call), then Batch name, Created by,
//    Created on, Staff, counts.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { SortFilterHeader } from "../Dashboard/DashboardCommonComponents/BucketCard";
import useTableFilters from "./useTableFilters";
import { REPORT_ROUTE, addDays, batchEndedLines, batchStatus, callByText, conversion, isoDay, shareModeText, shortDay, shortDayTime } from "./callOutreachWork";
import ManagerNote from "./ManagerNote";

/** A search box in the header, like the dashboard's Customer column. */
function HeaderSearch({ value, onChange, placeholder }) {
  return (
    <div className="co-th-search">
      <Search size={12} aria-hidden="true" />
      <input type="text" value={value || ""} placeholder={placeholder} aria-label={placeholder}
        onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function FilterNote({ table, count, total, noun }) {
  if (!table.activeCount) return null;
  return (
    <div className="co-table-filter-note">
      Showing {count} of {total} {noun} ·{" "}
      <button type="button" className="co-text-button" onClick={table.clearAll}>Clear filters</button>
    </div>
  );
}

const PERSON_COLUMNS = {
  name: { value: (p) => p.name || p.userId, type: "text" },
  branch: { value: (p) => p.branch || "", type: "select" },
  assignedBy: { value: (p) => p.assignedByNames || "", type: "text" },
  assigned: { value: (p) => p.assigned, type: "number" },
  toCall: { value: (p) => p.toCall, type: "number" },
  callback: { value: (p) => p.callback, type: "number" },
  notInterested: { value: (p) => p.notInterested, type: "number" },
  notReached: { value: (p) => p.notReached, type: "number" },
  attemptsUsedUp: { value: (p) => p.attemptsUsedUp, type: "number" },
  leads: { value: (p) => p.leads, type: "number" },
  conversion: { value: (p) => (p.called ? p.leads / p.called : -1), type: "number" },
  lastCallAt: { value: (p) => p.lastCallAt || "", type: "number" },
  callBy: { value: (p) => p.callByFrom || "9999", type: "number" },
};

/** Still calling: the person has contacts to call or call back. Otherwise all their work is finished. */
export function isPersonCalling(person) {
  return person.toCall + person.callback > 0;
}

export function PersonTable({ people: allPeople, loaded = true, canManage = false, onTakeBackAll }) {
  const today = isoDay();
  const [part, setPart] = useState("open");
  const list = useMemo(() => allPeople || [], [allPeople]);
  const calling = useMemo(() => list.filter(isPersonCalling), [list]);
  const finished = useMemo(() => list.filter((p) => !isPersonCalling(p)), [list]);
  const people = part === "done" ? finished : calling;
  const table = useTableFilters(people, PERSON_COLUMNS);
  const rows = table.shown;
  const totals = rows.reduce((sum, p) => ({
    assigned: sum.assigned + p.assigned, toCall: sum.toCall + p.toCall, callback: sum.callback + p.callback,
    notInterested: sum.notInterested + p.notInterested, notReached: sum.notReached + p.notReached, attemptsUsedUp: sum.attemptsUsedUp + (p.attemptsUsedUp || 0),
    leads: sum.leads + p.leads, called: sum.called + p.called,
  }), { assigned: 0, toCall: 0, callback: 0, notInterested: 0, notReached: 0, attemptsUsedUp: 0, leads: 0, called: 0 });

  return (
    <>
      <div className="co-subtabs" role="tablist" aria-label="Staff">
        <button type="button" role="tab" aria-selected={part === "open"} className={part === "open" ? "is-on" : undefined} onClick={() => setPart("open")}>
          Still calling <span className="co-tab-count">{calling.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={part === "done"} className={part === "done" ? "is-on" : undefined} onClick={() => setPart("done")}>
          Finished <span className="co-tab-count">{finished.length}</span>
        </button>
        <span className="co-sub">
          {part === "open" ? "Staff with contacts still to call or call back." : "Staff with nothing left to call: their results stay here as a record."}
        </span>
      </div>
    <div className="co-table-box">
      <FilterNote table={table} count={rows.length} total={people.length} noun="staff" />
      <table className="co-table co-sort-table co-capsule-table">
        <thead>
          <tr>
            <th scope="col" className="co-serial">#</th>
            <th scope="col" style={{ width: "17%" }}>
              <SortFilterHeader {...table.header("name", "Staff", { filter: false })} />
              <HeaderSearch value={table.filters.name} placeholder="Staff name"
                onChange={(value) => table.setFilter("name", value)} />
            </th>
            <th scope="col" style={{ width: "11%" }}><SortFilterHeader {...table.header("branch", "Branch")} /></th>
            <th scope="col" style={{ width: "12%" }}><SortFilterHeader {...table.header("assignedBy", "Assigned by")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("assigned", "Assigned")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("toCall", "To call")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("callback", "Call back")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("notInterested", "Not interested", { wrap: true })} /></th>
            <th scope="col"><SortFilterHeader {...table.header("notReached", "Not reachable", { wrap: true })} /></th>
            <th scope="col"><SortFilterHeader {...table.header("attemptsUsedUp", "Attempts used up", { wrap: true })} /></th>
            <th scope="col"><SortFilterHeader {...table.header("leads", "Leads")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("conversion", "Conversion")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("callBy", "Call by")} /></th>
            <th scope="col"><SortFilterHeader {...table.header("lastCallAt", "Last call")} /></th>
            <th scope="col"><span className="co-visually-hidden">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((person, index) => {
            const to = `${REPORT_ROUTE}/Staff/${encodeURIComponent(person.userId)}`;
            const quiet = !person.lastCallAt || String(person.lastCallAt).slice(0, 10) < addDays(today, -2);
            return (
              <tr key={person.userId}>
                <td className="co-serial">{index + 1}.</td>
                <td className="co-cap-main"><Link className="co-row-link" to={to}>{person.name || person.userId}</Link></td>
                <td data-label="Branch">{person.branch || <span className="co-muted">—</span>}</td>
                <td data-label="Assigned by">{person.assignedByNames || <span className="co-muted">—</span>}</td>
                <td className="co-num" data-label="Assigned">{person.assigned}</td>
                <td className={`co-num${person.overdue ? " co-warn-text" : ""}`} data-label="To call">{person.toCall}{person.overdue ? ` · ${person.overdue} late` : ""}</td>
                <td className="co-num" data-label="Call back">{person.callback}</td>
                <td className="co-num" data-label="Not interested">{person.notInterested}</td>
                <td className="co-num" data-label="Not reachable">{person.notReached}</td>
                <td className="co-num" data-label="Attempts used up">{person.attemptsUsedUp || 0}</td>
                <td className="co-num co-good-text" data-label="Leads">{person.leads}</td>
                <td className="co-num" data-label="Conversion">{conversion(person.leads, person.called)}</td>
                <td className={`co-nowrap${person.overdue ? " co-warn-text" : ""}`} data-label="Call by"
                  title={person.noCallBy ? `${person.noCallBy} contact${person.noCallBy === 1 ? "" : "s"} given with no call-by date` : undefined}>
                  {callByText(person.callByFrom, person.callByTo, today)}
                  {person.callByFrom && person.noCallBy ? <div className="co-sub">{person.noCallBy} not set</div> : null}
                </td>
                <td className={`co-nowrap${quiet && person.toCall ? " co-warn-text" : ""}`} data-label="Last call">{person.lastCallAt ? shortDayTime(person.lastCallAt, today) : "No calls yet"}</td>
                <td className="co-actions-right co-cap-side">
                  <Link className="co-link-text" to={to}>View contacts →</Link>
                  {canManage && onTakeBackAll && person.toCall + person.callback > 0 ? (
                    <button type="button" className="co-button-warn co-button-small co-take-all"
                      onClick={() => onTakeBackAll({ staffUserId: person.userId }, person.name || person.userId, person.toCall + person.callback,
                        { mine: person.openByMe, others: person.openAssignedByOthers })}>
                      Take back all
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
        {rows.length > 1 ? (
          <tfoot>
            <tr>
              <td />
              <td className="co-cap-main">Total</td>
              <td /><td />
              <td className="co-num" data-label="Assigned">{totals.assigned}</td>
              <td className="co-num" data-label="To call">{totals.toCall}</td>
              <td className="co-num" data-label="Call back">{totals.callback}</td>
              <td className="co-num" data-label="Not interested">{totals.notInterested}</td>
              <td className="co-num" data-label="Not reachable">{totals.notReached}</td>
              <td className="co-num" data-label="Attempts used up">{totals.attemptsUsedUp}</td>
              <td className="co-num co-good-text" data-label="Leads">{totals.leads}</td>
              <td className="co-num" data-label="Conversion">{conversion(totals.leads, totals.called)}</td>
              <td /><td /><td />
            </tr>
          </tfoot>
        ) : null}
      </table>
      {loaded && people.length === 0 ? (
        <p className="co-empty">
          {list.length === 0 ? "No contacts in this period."
            : part === "open" ? "Nobody has contacts left to call. See the Finished tab for results."
              : "Nobody has finished all their contacts yet."}
        </p>
      ) : null}
      {people.length > 0 && rows.length === 0 ? <p className="co-empty">No staff match these filters.</p> : null}
    </div>
    </>
  );
}

const BATCH_COLUMNS = {
  batchName: { value: (b) => b.batchName || `Batch ${b.batchId}`, type: "text" },
  createdBy: { value: (b) => b.createdByName || b.createdBy || "", type: "select" },
  createdAt: { value: (b) => b.createdAt || "", type: "number" },
  staff: { value: (b) => b.staff || "", type: "text" },
  total: { value: (b) => b.total, type: "number" },
  called: { value: (b) => b.called, type: "number" },
  leads: { value: (b) => b.leads, type: "number" },
  notInterested: { value: (b) => b.notInterested, type: "number" },
  stillToCall: { value: (b) => b.toCall + b.waiting, type: "number" },
  callBy: { value: (b) => b.callBy || "9999", type: "number" },
  note: { value: (b) => b.note || "", type: "text" },
  status: { value: (b) => batchStatus(b).label, type: "select" },
  ended: { value: (b) => batchEndedLines(b).join(" "), type: "text" },
};

/** Completed: nobody is left to call or waiting to be given (every contact called, or all taken back). */
export function isBatchCompleted(batch) {
  return batch.toCall === 0 && batch.waiting === 0;
}

export function BatchTable({ batches, canManage, onStop, onTakeBackAll, loaded = true }) {
  const today = isoDay();
  const [part, setPart] = useState("open");
  const list = useMemo(() => batches || [], [batches]);
  const completed = useMemo(() => list.filter(isBatchCompleted), [list]);
  const open = useMemo(() => list.filter((b) => !isBatchCompleted(b)), [list]);
  const partRows = part === "done" ? completed : open;
  const table = useTableFilters(partRows, BATCH_COLUMNS);
  const rows = table.shown;

  return (
    <>
      <div className="co-subtabs" role="tablist" aria-label="Batches">
        <button type="button" role="tab" aria-selected={part === "open"} className={part === "open" ? "is-on" : undefined} onClick={() => setPart("open")}>
          In progress <span className="co-tab-count">{open.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={part === "done"} className={part === "done" ? "is-on" : undefined} onClick={() => setPart("done")}>
          Completed <span className="co-tab-count">{completed.length}</span>
        </button>
        <span className="co-sub">
          {part === "open" ? "Batches with contacts still to call." : "Nothing left to call: every contact called, or the rest stopped or taken back."}
        </span>
      </div>
      <div className="co-table-box">
        <FilterNote table={table} count={rows.length} total={partRows.length} noun="batches" />
        <table className="co-table co-sort-table co-capsule-table">
          <thead>
            <tr>
              <th scope="col" className="co-serial">#</th>
              <th scope="col" style={{ width: "20%" }}>
                <SortFilterHeader {...table.header("batchName", "Batch name", { filter: false })} />
                <HeaderSearch value={table.filters.batchName} placeholder="Batch name"
                  onChange={(value) => table.setFilter("batchName", value)} />
              </th>
              <th scope="col"><SortFilterHeader {...table.header("createdBy", "Created by")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("createdAt", "Created on")} /></th>
              {part === "done" ? <th scope="col" style={{ width: "14%" }}><SortFilterHeader {...table.header("ended", "How it ended")} /></th> : null}
              <th scope="col" style={{ width: "16%" }}><SortFilterHeader {...table.header("staff", "Staff")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("total", "Contacts")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("called", "Called")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("leads", "Leads")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("notInterested", "Not interested", { wrap: true })} /></th>
              <th scope="col"><SortFilterHeader {...table.header("stillToCall", "Still to call", { wrap: true })} /></th>
              <th scope="col"><SortFilterHeader {...table.header("callBy", "Call by")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("note", "Manager's note")} /></th>
              <th scope="col"><SortFilterHeader {...table.header("status", "Handing out", { wrap: true })} /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((batch, index) => {
              const status = batchStatus(batch);
              const to = `${REPORT_ROUTE}/Batch/${batch.batchId}`;
              return (
                <tr key={batch.batchId}>
                  <td className="co-serial">{index + 1}.</td>
                  <td className="co-cap-main">
                    <Link className="co-row-link" to={to}>{batch.batchName || `Batch ${batch.batchId}`}</Link>
                    <div className="co-sub">{shareModeText(batch)}</div>
                  </td>
                  <td className="co-nowrap" data-label="By">{batch.createdByName || batch.createdBy}</td>
                  <td className="co-nowrap" data-label="On">{shortDayTime(batch.createdAt, today)}</td>
                  {part === "done" ? (
                    <td className="co-ended" data-label="How it ended">
                      {batchEndedLines(batch, today).map((line) => <div key={line}>{line}</div>)}
                    </td>
                  ) : null}
                  <td className="co-cap-wide" data-label="Staff">{batch.staff}</td>
                  <td className="co-num" data-label="Contacts">
                    {batch.takenBack > 0 ? (
                      <span title={`${batch.total + batch.takenBack} assigned, ${batch.takenBack} taken back`}>
                        {batch.total} <span className="co-sub">of {batch.total + batch.takenBack}</span>
                        <div className="co-sub">{batch.takenBack} taken back</div>
                      </span>
                    ) : batch.total}
                  </td>
                  <td className="co-num" data-label="Called">{batch.called}</td>
                  <td className="co-num co-good-text" data-label="Leads">{batch.leads}</td>
                  <td className="co-num" data-label="Not interested">{batch.notInterested}</td>
                  <td className="co-num" data-label="Still to call">{batch.toCall + batch.waiting}</td>
                  <td className={`co-nowrap${batch.callBy && batch.toCall + batch.waiting > 0 && String(batch.callBy).slice(0, 10) < today ? " co-warn-text" : ""}`} data-label="Call by">
                    {batch.callBy ? shortDay(batch.callBy, today) : <span className="co-sub">Not set</span>}
                  </td>
                  <td className="co-note-cell" data-label="Manager's note"><ManagerNote note={batch.note} /></td>
                  <td className="co-cap-side">
                    <span className={`co-pill co-pill-${status.tone}`}>{status.label}</span>
                    {status.canStop && canManage && batch.canChange ? (
                      <button type="button" className="co-button-warn co-button-small" onClick={() => onStop(batch)}>Stop</button>
                    ) : null}
                    {canManage && batch.canChange && onTakeBackAll && batch.toCall + batch.waiting > 0 ? (
                      <button type="button" className="co-button-warn co-button-small co-take-all"
                        onClick={() => onTakeBackAll({ batchId: batch.batchId }, batch.batchName || `Batch ${batch.batchId}`, batch.toCall + batch.waiting,
                          { mine: batch.toCall + batch.waiting, others: "" })}>
                        Take back all
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loaded && partRows.length === 0 ? (
          <p className="co-empty">{part === "done" ? "No completed batches in this period." : "No batches in progress in this period."}</p>
        ) : null}
        {partRows.length > 0 && rows.length === 0 ? <p className="co-empty">No batches match these filters.</p> : null}
      </div>
    </>
  );
}
