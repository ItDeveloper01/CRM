// Release V8 · Call Outreach (2026-12-17): "Log call" window on My calls.
// Four outcomes: Interested (save, then open the lead form), Call back later (pick a date),
// Not interested (reason from Reason Master; for "Competitor", which company), Could not reach.
// Two counts, each with the manager's limit: call attempts (Interested, Call back later, Not interested;
// at the limit a call back closes the contact) and Could not reach (at the limit: Not reachable).
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { saveCallOutcome } from "../api/callOutreachApi";
import { formatPhone } from "./callOutreachHelpers";
import CallHistory from "./CallHistory";
import WaitOverlay from "./WaitOverlay";
import CompetitorPicker from "../Competitors/CompetitorPicker";
import { EMPTY_COMPETITOR } from "../Competitors/competitorApi";
import {
  OUTCOMES,
  callbackChoices,
  isoDay,
  logCallProblem,
  triesNote,
  toLogCallBody,
} from "./callOutreachWork";

export default function LogCallDialog({ token, row, lookups, onClose, onSaved, onOpenLeadForm }) {
  const today = isoDay();
  const quickDays = callbackChoices(today);
  const [form, setForm] = useState({
    outcome: row.state === "callback" ? "Interested" : "",
    reply: "",
    callbackOn: quickDays[0].value,
    reasonId: "",
    competitor: EMPTY_COMPETITOR,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showProblem, setShowProblem] = useState(false);
  const closeRef = useRef(null);

  const competitorReasonId = lookups?.competitorReasonId;
  const problem = logCallProblem(form, competitorReasonId, today);
  const isCompetitor = form.outcome === "NotInterested" && Number(form.reasonId) === Number(competitorReasonId);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const set = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  };

  const save = async () => {
    if (problem) {
      setShowProblem(true);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await saveCallOutcome(row.assignmentId, toLogCallBody(form, competitorReasonId), token);
      if (form.outcome === "Interested") onOpenLeadForm(row);
      else onSaved(result);
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  };

  const callNumber = (row.calls || 0) + 1;
  let note = "";
  if (["Callback", "NotInterested", "NotReached"].includes(form.outcome)) note = triesNote(form.outcome, row.tries, row.maxTries, row.attempts, row.maxAttempts);
  if (form.outcome === "Interested") note = "The lead form opens with this mobile number filled in. The lead is created by you, and this contact shows as Lead created once it is saved.";
  const noteIsWarning = (form.outcome === "NotReached" && row.maxTries && (row.tries || 0) + 1 >= row.maxTries) ||
    (form.outcome === "Callback" && row.maxAttempts && (row.attempts || 0) + 1 >= row.maxAttempts);

  return (
    <div className="co-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <WaitOverlay visible={saving} label="Saving the call..." />
      <div className="co-dialog co-logcall" role="dialog" aria-modal="true" aria-labelledby="co-logcall-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-logcall-title">{row.name || "(no name)"}</h2>
            <p>
              {formatPhone(row.mobileCountryCode, row.mobileNo)} · Call {callNumber}
              {row.calls ? ` (called ${row.calls} time${row.calls === 1 ? "" : "s"} before)` : ""}
            </p>
          </div>
          <button type="button" ref={closeRef} className="co-icon-button" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="co-logcall-body">
          {row.history?.length || row.lastReply ? (
            <div className="co-logcall-history">
              <span className="co-sub">Earlier calls</span>
              <CallHistory history={row.history} fallback={row.lastReply} shown={5} />
            </div>
          ) : null}

          <fieldset className="co-fieldset">
            <legend>How did the call go?</legend>
            <div className="co-outcomes">
              {OUTCOMES.map((outcome) => (
                <button key={outcome.value} type="button" aria-pressed={form.outcome === outcome.value}
                  className={`co-outcome${form.outcome === outcome.value ? " is-on" : ""}`}
                  onClick={() => set("outcome", outcome.value)}>
                  <span>{outcome.label}</span>
                  <small>{outcome.help}</small>
                </button>
              ))}
            </div>
          </fieldset>

          {form.outcome === "Callback" ? (
            <div className="co-fieldset">
              <span className="co-legend">Call back on</span>
              <div className="co-chips">
                {quickDays.map((day) => (
                  <button key={day.label} type="button" aria-pressed={form.callbackOn === day.value}
                    className={`co-chip${form.callbackOn === day.value ? " is-on" : ""}`}
                    onClick={() => set("callbackOn", day.value)}>
                    {day.label}
                  </button>
                ))}
                <input type="date" className="co-chip-date" value={form.callbackOn} min={today}
                  aria-label="Call back on (pick a date)" onChange={(event) => set("callbackOn", event.target.value)} />
              </div>
            </div>
          ) : null}

          {form.outcome === "NotInterested" ? (
            <div className="co-fieldset">
              <span className="co-legend">Reason</span>
              <div className="co-chips">
                {(lookups?.reasons || []).map((reason) => (
                  <button key={reason.id} type="button" aria-pressed={Number(form.reasonId) === reason.id}
                    className={`co-chip${Number(form.reasonId) === reason.id ? " is-on" : ""}`}
                    onClick={() => set("reasonId", String(reason.id))}>
                    {reason.name}
                  </button>
                ))}
              </div>
              {isCompetitor ? (
                <div className="co-competitor">
                  <CompetitorPicker token={token} value={form.competitor} onChange={(next) => set("competitor", next)}
                    error={showProblem && problem.startsWith("Enter which company") ? problem : ""} />
                </div>
              ) : null}
            </div>
          ) : null}

          <label className="co-field co-field-note">
            <span>
              What did the customer say?
              <span className="co-note-count">{form.outcome === "NotReached" ? "optional · " : ""}{form.reply.length}/500</span>
            </span>
            <textarea rows={3} maxLength={500} value={form.reply}
              placeholder="e.g. Planning Kerala in Feb with parents, call after 6 pm"
              onChange={(event) => set("reply", event.target.value)} />
          </label>

          {note ? <div className={`co-callout${noteIsWarning ? " is-warning" : ""}`}>{note}</div> : null}
          {showProblem && problem ? <div className="co-error co-error-inline" role="alert">{problem}</div> : null}
          {error ? <div className="co-error co-error-inline" role="alert">{error}</div> : null}
        </div>

        <div className="co-dialog-foot">
          <button type="button" className="co-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="co-button-primary" onClick={save} disabled={saving}>
            {saving ? "Saving…" : form.outcome === "Interested" ? "Save & open lead form" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
