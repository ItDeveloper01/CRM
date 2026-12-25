// Release V8 · Birthday and anniversary reminders added by hand (2026-12-25): shows the date saved on the contact
// and asks how long before it to remind. The date is only read here; it is entered in Phone Book.
import { useEffect, useState } from "react";
import { addDays, daysBetween, formatReminderDate, getContactReminderDates, todayText } from "./customReminderApi";

const DAYS_BEFORE = [0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 30];
const OWN_DATE = "own";
export const daysText = (n) => (n === 0 ? "on the day" : `${n} day${n === 1 ? "" : "s"} before`);

/** The saved date of this contact: { row } or { problem }; null while loading or when there is nothing to load. */
export function useContactDate(token, leadId, contactDateField) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    setResult(null);
    if (!leadId || !contactDateField) return undefined;
    let active = true;
    getContactReminderDates(leadId, token)
      .then((rows) => active && setResult({ row: (rows || []).find((r) => r.contactDateField === contactDateField) || {} }))
      .catch((error) => active && setResult({ problem: error.message }));
    return () => { active = false; };
  }, [token, leadId, contactDateField]);
  return result;
}

export default function ContactDateFields({ typeName, contactDate, reminderDate, ownDate, onChange, error }) {
  if (!contactDate) return <p className="lr-note" role="status">Loading the date...</p>;
  if (contactDate.problem) return <p className="lr-error" role="alert">{contactDate.problem}</p>;
  const { savedDate, nextDate, contactName, automaticDaysBefore = [] } = contactDate.row;
  if (!nextDate) {
    return (
      <div className="lr-note" role="alert">
        <strong>{typeName}: -</strong><br />
        No date is saved for {contactName || "this contact"}. Add it in Phone Book to set this reminder.
      </div>
    );
  }

  const today = todayText();
  const choices = DAYS_BEFORE.filter((n) => addDays(nextDate, -n) >= today);
  const stillToCome = automaticDaysBefore.filter((n) => addDays(nextDate, -n) >= today);
  const chosen = reminderDate ? daysBetween(reminderDate, nextDate) : null;
  const value = ownDate || (reminderDate && !choices.includes(chosen)) ? OWN_DATE : chosen === null ? "" : String(chosen);
  return (
    <>
      <div className="lr-note">
        <strong>{typeName}: {formatReminderDate(savedDate)}</strong><br />
        Next on {formatReminderDate(nextDate)}{nextDate === today ? " (today)" : ""}
        {stillToCome.length > 0 && <><br />You will already be reminded {stillToCome.map(daysText).join(" and ")}.</>}
      </div>
      <div className="lr-pair">
        <label>
          Remind me
          <select value={value} aria-invalid={!!error}
            onChange={(e) => (e.target.value === OWN_DATE || e.target.value === ""
              ? onChange({ ownDate: e.target.value === OWN_DATE, reminderDate: "" })
              : onChange({ ownDate: false, reminderDate: addDays(nextDate, -Number(e.target.value)) }))}>
            <option value="">Select</option>
            {choices.map((n) => <option key={n} value={n}>{n === 0 ? "On the day" : daysText(n)}</option>)}
            <option value={OWN_DATE}>Custom date</option>
          </select>
          {error && value !== OWN_DATE && <span className="lr-error">{error}</span>}
        </label>
        {value === OWN_DATE ? (
          <label>
            Date
            <input type="date" min={today} max={nextDate} value={reminderDate} onChange={(e) => onChange({ ownDate: true, reminderDate: e.target.value })} aria-invalid={!!error} />
            {error && <span className="lr-error">{error}</span>}
          </label>
        ) : reminderDate && <p className="lr-on">Shows on<br /><strong>{formatReminderDate(reminderDate)}</strong></p>}
      </div>
    </>
  );
}
