// Release V8 · "View travels" content: summary tiles, every enquiry, outreach calls in a pop-up.
// Shared by the Call Outreach "View travels" window (TravelsDialog) and the Phone Book Enquiries tab.
// Needs a parent with class "call-outreach" (its CSS variables) and CallOutreach.css loaded.
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatAmount, formatDate, statusTone } from "./callOutreachHelpers";
import { STATES } from "./callOutreachWork";
import CallHistory from "./CallHistory";

/** Row key: LeadCategoryMaster Id + enquiry id. */
export const enquiryKey = (enquiry) => `${enquiry.categoryId}-${enquiry.enquiryId}`;
// Vertical name (CRMMaster.LeadCategoryMaster.Category)
const verticalName = (enquiry) => enquiry.category;

// Outreach that created this enquiry (CallOutreachAssignment.ResultCategoryId / ResultEnquiryId)
const isOutreachOf = (item, enquiry) =>
  item.state === "lead" && item.resultEnquiryId === enquiry.enquiryId && item.resultCategoryId === enquiry.categoryId;

/** Pop-up with outreach calls; Escape closes only this pop-up, not the window behind it. */
function OutreachCallsDialog({ title, items, onClose }) {
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="co-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="co-dialog co-outreach-dialog" role="dialog" aria-modal="true" aria-labelledby="co-outreach-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-outreach-title">{title}</h2>
            <p>{items.length} {items.length === 1 ? "outreach" : "outreaches"}</p>
          </div>
          <button ref={closeRef} type="button" className="co-icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <section className="co-past-outreach" aria-label={title}>
          <ol>
            {items.map((item) => {
              const state = STATES[item.state] || STATES.no;
              const why = item.competitor ? `${item.reason || "Competitor"}: went with ${item.competitor}` : item.reason;
              return (
                <li key={item.assignmentId}>
                  <div className="co-past-head">
                    <span className={`co-pill co-pill-${state.tone}`}>{state.label}</span>
                    <strong>{item.assignedToName || item.assignedTo || "—"}</strong>
                    <span className="co-sub">{[item.batchName, item.closedAt ? `closed ${formatDate(item.closedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                  </div>
                  {why ? <div className="co-sub">{why}</div> : null}
                  {item.state === "lead" ? <div className="co-sub">{item.resultCategory} enquiry #{item.resultEnquiryId}</div> : null}
                  <CallHistory history={item.history} fallback={item.lastReply} showCaller shown={5} />
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}

/**
 * history: GetContactTravelHistory / GetCustomerTravelHistory result (null while loading).
 * showPostponed / showVerticals: extra tiles (Phone Book); Call Outreach leaves them off.
 * onOpenEnquiry(enquiry): when given, each row gets an Open button (Phone Book: open the lead to update).
 * openingKey: enquiryKey of the row being opened (button shows "Opening...").
 */
export default function TravelsPanel({
  history,
  error = "",
  fallbackContact = {},
  showPostponed = false,
  showVerticals = false,
  onOpenEnquiry,
  openingKey = "",
}) {
  const [outreachShown, setOutreachShown] = useState(null); // { title, items }
  const contact = history?.contact ?? fallbackContact;
  const enquiries = useMemo(() => history?.enquiries ?? [], [history]);
  const pastOutreach = useMemo(() => history?.pastOutreach ?? [], [history]);
  const canOpen = typeof onOpenEnquiry === "function";
  const hasOutreach = pastOutreach.length > 0;

  // Enquiries per vertical (only the verticals this person has)
  const verticals = useMemo(() => {
    const counts = new Map();
    enquiries.forEach((enquiry) => {
      const name = verticalName(enquiry);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [...counts.entries()];
  }, [enquiries]);

  return (
    <>
      <div className="co-summary">
        <div><span>Trips with us</span><strong className="co-text-confirmed">{contact.confirmedCount ?? 0}</strong></div>
        <div><span>Lost</span><strong className="co-text-lost">{contact.lostCount ?? 0}</strong></div>
        <div><span>Open</span><strong>{contact.openCount ?? 0}</strong></div>
        {showPostponed ? <div><span>Postponed</span><strong>{contact.postponedCount ?? 0}</strong></div> : null}
        <div><span>Confirmed value</span><strong>{formatAmount(contact.confirmedValue) || "—"}</strong></div>
      </div>

      {history && ((showVerticals && verticals.length > 0) || hasOutreach) ? (
        <div className="co-travels-toolbar">
          {showVerticals ? (
            <div className="co-vertical-counts" aria-label="Enquiries by vertical">
              {verticals.map(([name, count]) => (
                <span key={name} className="co-vertical-count">{name} <strong>{count}</strong></span>
              ))}
            </div>
          ) : <span />}
          {hasOutreach ? (
            <button
              type="button"
              className="co-link-button"
              onClick={() => setOutreachShown({ title: "All outreach calls", items: pastOutreach })}
            >
              Outreach calls ({pastOutreach.length})
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? <div className="co-error" role="alert">{error}</div> : null}
      {!history && !error ? <p className="co-message">Loading travels…</p> : null}

      {history ? (
        <div className="co-table-box co-dialog-table">
          <table className="co-table co-card-table">
            <thead>
              <tr>
                <th scope="col" className="co-serial">#</th>
                <th scope="col" style={{ width: "12%" }}>Travel date</th>
                <th scope="col" style={{ width: "12%" }}>Type</th>
                <th scope="col" style={{ width: "18%" }}>Destination</th>
                <th scope="col" style={{ width: "11%" }}>Status</th>
                <th scope="col" style={{ width: "11%" }}>Amount</th>
                <th scope="col" style={{ width: "13%" }}>Handled by</th>
                <th scope="col" style={{ width: "9%" }}>Lead ID</th>
                {hasOutreach ? <th scope="col" style={{ width: "9%" }}>Outreach</th> : null}
                {canOpen ? <th scope="col" style={{ width: "8%" }}><span className="sr-only">Open</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {enquiries.map((enquiry, index) => {
                const key = enquiryKey(enquiry);
                const outreach = hasOutreach ? pastOutreach.filter((item) => isOutreachOf(item, enquiry)) : [];
                return (
                  <tr key={key}>
                    <td className="co-serial co-card-serial">{index + 1}.</td>
                    <td data-label="Travel date">{formatDate(enquiry.travelDate) || <span className="co-muted">—</span>}</td>
                    <td data-label="Type">{verticalName(enquiry)}</td>
                    <td className="co-ellipsis co-card-wide" data-label="Destination" title={enquiry.destination || ""}>{enquiry.destination || <span className="co-muted">—</span>}</td>
                    <td data-label="Status"><span className={`co-pill co-pill-${statusTone(enquiry.statusName)}`}>{enquiry.statusName || "—"}</span></td>
                    <td data-label="Amount">{formatAmount(enquiry.finalAmount) || <span className="co-muted">—</span>}</td>
                    <td data-label="Handled by">{enquiry.assigneeName || enquiry.assigneeUserId || <span className="co-muted">—</span>}</td>
                    <td data-label="Lead ID">{enquiry.leadId}</td>
                    {hasOutreach ? (
                      <td data-label="Outreach">
                        {outreach.length ? (
                          <button
                            type="button"
                            className="co-link-button"
                            onClick={() => setOutreachShown({ title: `Outreach for ${verticalName(enquiry)} #${enquiry.enquiryId}`, items: outreach })}
                          >
                            View ({outreach.length})
                          </button>
                        ) : <span className="co-muted">—</span>}
                      </td>
                    ) : null}
                    {canOpen ? (
                      <td data-label="">
                        <button
                          type="button"
                          className="co-link-button"
                          onClick={() => onOpenEnquiry(enquiry)}
                          disabled={openingKey === key}
                          title={`Open this ${verticalName(enquiry)} lead`}
                        >
                          {openingKey === key ? "Opening…" : "Open"}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {enquiries.length === 0 ? <p className="co-empty">No enquiries yet.</p> : null}
        </div>
      ) : null}

      {outreachShown ? (
        <OutreachCallsDialog
          title={outreachShown.title}
          items={outreachShown.items}
          onClose={() => setOutreachShown(null)}
        />
      ) : null}
    </>
  );
}
