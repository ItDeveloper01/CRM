// Release V8 · Call Outreach: "View travels" window, shared by Assign Contacts and My Calls.
// Shows every enquiry this person made with us, across all their Lead rows.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { getCallOutreachTravels } from "../api/callOutreachApi";
import { formatAmount, formatDate, formatPhone, fullName, statusTone } from "./callOutreachHelpers";
import { STATES } from "./callOutreachWork";
import CallHistory from "./CallHistory";

/** person needs leadId; name / mobile are shown until the history arrives. */
export default function TravelsDialog({ person, token, onClose }) {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const closeRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getCallOutreachTravels(person.leadId, token, controller.signal)
      .then(setHistory)
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message);
      });
    return () => controller.abort();
  }, [person.leadId, token]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const contact = history?.contact ?? person;
  const enquiries = history?.enquiries ?? [];
  const pastOutreach = history?.pastOutreach ?? [];

  return (
    <div className="co-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="co-dialog" role="dialog" aria-modal="true" aria-labelledby="co-travels-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-travels-title">{fullName(contact) || person.name || "(no name)"}</h2>
            <p>
              {formatPhone(contact.mobileCountryCode, contact.mobileNo)}
              {contact.city ? ` · ${contact.city}` : ""}
              {contact.leadCount > 1 ? ` · ${contact.leadCount} lead records with this number` : ""}
            </p>
          </div>
          <button ref={closeRef} type="button" className="co-icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="co-summary">
          <div><span>Trips with us</span><strong className="co-text-confirmed">{contact.confirmedCount}</strong></div>
          <div><span>Lost</span><strong className="co-text-lost">{contact.lostCount}</strong></div>
          <div><span>Open</span><strong>{contact.openCount}</strong></div>
          <div><span>Confirmed value</span><strong>{formatAmount(contact.confirmedValue) || "—"}</strong></div>
        </div>

        {error ? <div className="co-error" role="alert">{error}</div> : null}
        {!history && !error ? <p className="co-message">Loading travels…</p> : null}

        {history ? (
          <div className="co-table-box co-dialog-table">
            <table className="co-table co-card-table">
              <thead>
                <tr>
                  <th scope="col" className="co-serial">#</th>
                  <th scope="col" style={{ width: "13%" }}>Travel date</th>
                  <th scope="col" style={{ width: "13%" }}>Type</th>
                  <th scope="col" style={{ width: "26%" }}>Destination</th>
                  <th scope="col" style={{ width: "12%" }}>Status</th>
                  <th scope="col" style={{ width: "12%" }}>Amount</th>
                  <th scope="col" style={{ width: "14%" }}>Handled by</th>
                  <th scope="col" style={{ width: "10%" }}>Lead ID</th>
                </tr>
              </thead>
              <tbody>
                {enquiries.map((enquiry, index) => (
                  <tr key={`${enquiry.category}-${enquiry.enquiryId}`}>
                    <td className="co-serial co-card-serial">{index + 1}.</td>
                    <td data-label="Travel date">{formatDate(enquiry.travelDate) || <span className="co-muted">—</span>}</td>
                    <td data-label="Type">{enquiry.category}</td>
                    <td className="co-ellipsis co-card-wide" data-label="Destination" title={enquiry.destination || ""}>{enquiry.destination || <span className="co-muted">—</span>}</td>
                    <td data-label="Status"><span className={`co-pill co-pill-${statusTone(enquiry.statusName)}`}>{enquiry.statusName || "—"}</span></td>
                    <td data-label="Amount">{formatAmount(enquiry.finalAmount) || <span className="co-muted">—</span>}</td>
                    <td data-label="Handled by">{enquiry.assigneeName || enquiry.assigneeUserId || <span className="co-muted">—</span>}</td>
                    <td data-label="Lead ID">{enquiry.leadId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {enquiries.length === 0 ? <p className="co-empty">No enquiries yet.</p> : null}

            {pastOutreach.length ? (
              <section className="co-past-outreach" aria-label="Outreach calls before">
                <h3>Outreach calls before <span className="co-tab-count">{pastOutreach.length}</span></h3>
                <ol>
                  {pastOutreach.map((item) => {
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
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
