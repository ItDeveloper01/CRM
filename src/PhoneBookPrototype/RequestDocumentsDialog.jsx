// PROTOTYPE: email the customer the list of documents still missing for the family.
// In the prototype nothing is sent; the items are marked "Requested" on the family cards.
import React, { useMemo, useState } from "react";
import { Send } from "lucide-react";
import { Button, Field, Input, Modal } from "./ui";
import { docLabel } from "./documentConfig";

const keyOf = (m) => `${m.personId}:${m.type}`;

function buildBody(name, trip, items) {
  const byPerson = {};
  items.forEach((m) => (byPerson[m.personName] = [...(byPerson[m.personName] || []), docLabel(m.type)]));
  const lines = Object.entries(byPerson).map(([person, docs]) => `• ${person}: ${docs.join(", ")}`);
  return [
    `Dear ${name},`,
    "",
    `${trip ? `For your ${trip}, we` : "We"} still need the following documents:`,
    ...lines,
    "",
    "Please reply to this email with clear photos or scans of each document (front and back).",
    "",
    "Regards,",
    "Team Girikand Holidays",
  ].join("\n");
}

export default function RequestDocumentsDialog({ mainContact, missing = [], onSend, onClose }) {
  const [to, setTo] = useState(mainContact.email || "");
  const [trip, setTrip] = useState("");
  const [checked, setChecked] = useState(() => new Set(missing.map(keyOf)));
  const [edited, setEdited] = useState(null);
  const [reminderDays, setReminderDays] = useState(3);
  const [error, setError] = useState("");

  const items = useMemo(() => missing.filter((m) => checked.has(keyOf(m))), [missing, checked]);
  const body = edited ?? buildBody(mainContact.firstName, trip, items);

  const toggle = (m) =>
    setChecked((cur) => {
      const next = new Set(cur);
      next.has(keyOf(m)) ? next.delete(keyOf(m)) : next.add(keyOf(m));
      return next;
    });

  const send = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return setError("Enter a valid email address.");
    if (!items.length) return setError("Select at least one missing document.");
    onSend(items, { to: to.trim(), body, reminderDays });
  };

  return (
    <Modal
      title="Request missing documents"
      subtitle="Prototype: no email is sent. The selected items are marked as requested."
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <>
          {error && <span role="alert" className="mr-auto text-sm text-red-600">{error}</span>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={send}><Send size={14} /> Send request</Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[1.3fr_1fr]">
        <div className="space-y-3">
          <Field label="To *">
            <Input type="email" value={to} onChange={(e) => { setTo(e.target.value); setError(""); }} />
          </Field>
          <Field label="Trip (optional)" hint="Mentioned in the email, e.g. Dubai trip in Feb 2027">
            <Input value={trip} onChange={(e) => setTrip(e.target.value)} placeholder="Dubai trip in Feb 2027" />
          </Field>
          <Field label="Message" hint={edited !== null ? "Edited by you. Changing the list below no longer updates it." : "Updates as you tick items."}>
            <textarea value={body} onChange={(e) => setEdited(e.target.value)} rows={11} className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2" />
          </Field>
          {edited !== null && <Button variant="ghost" onClick={() => setEdited(null)}>Reset message</Button>}
        </div>
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Missing documents ({missing.length})</p>
            {missing.length === 0 && <p className="text-sm text-slate-500">Nothing is missing.</p>}
            <div className="space-y-1 rounded-lg border border-slate-200 p-2">
              {missing.map((m) => (
                <label key={keyOf(m)} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={checked.has(keyOf(m))} onChange={() => toggle(m)} />
                  {m.personName} · {docLabel(m.type)}
                </label>
              ))}
            </div>
          </div>
          <Field label="Remind after (days)" hint="If still missing, a reminder goes out automatically.">
            <Input type="number" min={1} max={30} value={reminderDays} onChange={(e) => setReminderDays(Number(e.target.value) || 3)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
