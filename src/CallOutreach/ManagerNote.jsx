// Release V8 (2026-12-19) · Call Outreach: the batch's note for the callers ("what to say"), shown in its own
// column next to Call by in every contact grid. Long notes are cut to three lines; the full text is on hover.
export default function ManagerNote({ note }) {
  return note
    ? <span className="co-note-text" title={note}>{note}</span>
    : <span className="co-sub">No note</span>;
}
