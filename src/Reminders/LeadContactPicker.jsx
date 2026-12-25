// Release V8 · Custom reminders: optional "Lead or contact" search of the add form opened from the sidebar.
// Lists only customers in the user's Phone Book; each contact is followed by its newest leads.
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { formatReminderDate, searchLeadsAndContacts } from "./customReminderApi";

const MIN_SEARCH = 2;
const SEARCH_DELAY_MS = 300;

const enquiryText = (e) => [`${e.categoryName} lead`, e.destination, e.createdAt && formatReminderDate(e.createdAt.slice(0, 10))].filter(Boolean).join(" · ");

/** value: { leadId, enquiryCategoryId?, enquiryId?, label } or null; search: the typed text, kept by the form. */
export default function LeadContactPicker({ value, onSelect, search, onSearch, token, error, required = false }) {
  const [result, setResult] = useState(null); // { text, rows } or { text, problem }
  const text = search.trim();

  useEffect(() => {
    if (value || text.length < MIN_SEARCH) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const rows = await searchLeadsAndContacts(text, token);
        if (active) setResult({ text, rows: rows || [] });
      } catch (problem) {
        if (active) setResult({ text, problem: problem.message });
      }
    }, SEARCH_DELAY_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [value, text, token]);

  if (value) {
    return (
      <div className="lr-picked">
        <span>{value.label}</span>
        <button type="button" className="lr-icon" onClick={() => onSelect(null)} aria-label="Remove lead or contact"><X size={16} /></button>
      </div>
    );
  }

  const shown = text.length >= MIN_SEARCH && result?.text === text ? result : null;
  return (
    <div className="lr-picker">
      <label>
        Lead or contact{required ? "" : " (optional)"}
        <input type="text" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search name or mobile" autoComplete="off" aria-invalid={!!error} />
      </label>
      {error && <span className="lr-error">{error}</span>}
      {text.length >= MIN_SEARCH && (
        <div className="lr-found" role="group" aria-label="Search results">
          {!shown && <p>Searching...</p>}
          {shown?.problem && <p className="lr-error">{shown.problem}</p>}
          {shown?.rows?.length === 0 && <p>No lead or contact found in your Phone Book.</p>}
          {shown?.rows?.map((c) => {
            const person = [c.name, c.mobile].filter(Boolean).join(" · ");
            return (
              <div key={c.leadId}>
                <button type="button" onClick={() => onSelect({ leadId: c.leadId, label: `Contact: ${person}` })}>
                  <strong>{person}</strong>
                </button>
                {c.enquiries.map((e) => (
                  <button type="button" key={`${e.categoryId}-${e.enquiryId}`} className="lr-found-lead"
                    onClick={() => onSelect({ leadId: c.leadId, enquiryCategoryId: e.categoryId, enquiryId: e.enquiryId, label: `Lead: ${person} (${enquiryText(e)})` })}>
                    {enquiryText(e)}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
