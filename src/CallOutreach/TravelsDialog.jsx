// Release V8 · Call Outreach: "View travels" window, shared by Assign Contacts and My Calls.
// Shows every enquiry this person made with us, across all their Lead rows.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { getCallOutreachTravels } from "../api/callOutreachApi";
import { formatPhone, fullName } from "./callOutreachHelpers";
import TravelsPanel from "./TravelsPanel";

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

        {/* Release V8: the content is shared with the Phone Book Enquiries tab */}
        <TravelsPanel history={history} error={error} fallbackContact={person} />
      </div>
    </div>
  );
}
