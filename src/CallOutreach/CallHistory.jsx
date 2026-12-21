// Release V8 · Call Outreach (2026-12-17): every call on a contact as a timeline, newest
// first, one entry per call: "Call 3 · date · outcome", with who called, the call-back date
// or reason, and what was said indented under it. Shows the latest few; "+N earlier" opens the rest.
import { useState } from "react";
import { OUTCOMES, isoDay, shortDay, shortDayTime } from "./callOutreachWork";

const OUTCOME_LABELS = Object.fromEntries(OUTCOMES.map((item) => [item.value, item.label]));

export default function CallHistory({ history, fallback, shown = 3, showCaller = false }) {
  const [open, setOpen] = useState(false);
  const today = isoDay();
  const calls = Array.isArray(history) ? history : [];

  if (calls.length === 0) {
    return fallback ? <span className="co-history-reply">“{fallback}”</span> : <span className="co-sub">—</span>;
  }

  const visible = open ? calls : calls.slice(0, shown);
  const hidden = calls.length - visible.length;

  return (
    <div className="co-history-box">
      <ol className="co-history">
        {visible.map((call, index) => {
          const number = calls.length - index; // newest first: Call 3, Call 2, Call 1
          const details = [
            call.outcome === "Callback" && call.callbackOn ? `Call back ${shortDay(call.callbackOn, today)}` : "",
            call.reason,
            call.competitor ? `went with ${call.competitor}` : "",
          ].filter(Boolean);
          return (
            <li key={`${call.calledAt}-${index}`} className={`is-${String(call.outcome).toLowerCase()}`}>
              <div className="co-history-head">
                <span className="co-history-no">Call {number}</span>
                <span className="co-history-outcome">{OUTCOME_LABELS[call.outcome] || call.outcome}</span>
                <span className="co-history-when">{shortDayTime(call.calledAt, today)}</span>
              </div>
              {details.length || showCaller ? (
                <div className="co-history-extra">
                  {[...details, showCaller ? `by ${call.calledByName || call.calledBy}` : ""].filter(Boolean).join(" · ")}
                </div>
              ) : null}
              {call.reply ? <div className="co-history-reply" title={call.reply}>“{call.reply}”</div> : null}
            </li>
          );
        })}
      </ol>
      {hidden > 0 || open ? (
        <button type="button" className="co-text-button co-history-more" onClick={() => setOpen((value) => !value)}>
          {open ? "Show less" : `+${hidden} earlier call${hidden === 1 ? "" : "s"}`}
        </button>
      ) : null}
    </div>
  );
}
