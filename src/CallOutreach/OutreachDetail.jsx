// Release V8 · Call Outreach (2026-12-17): drill-downs of the Outreach report.
//   /CallOutreach/Report/Batch/:batchId  - one batch: every contact in it and what they said
//   /CallOutreach/Report/Staff/:userId   - one staff member's contacts
//   /CallOutreach/Report/Results?result=nr&from=&to=  - every contact by call result, all staff and batches (Release V8, 2026-12-19)
// All can take back / give to / reopen contacts (ManageAssignments permission).
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Pencil, UserPlus, X } from "lucide-react";
import OutreachContactsTable from "./OutreachContactsTable";
import { useGetSessionUser } from "../SessionContext";
import { addStaffToBatch, updateBatchCallByAndNote, getCallOutreachTeam, getContactsByCallResult, getOutreachBatchContacts, getStaffMemberCalls, stopBatchHandout, takeBackAllOpenContacts } from "../api/callOutreachApi";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import useConfirmBox from "./useConfirmBox";
import { MAX_NOTE_LENGTH } from "./callOutreachHelpers";
import { REPORT_ROUTE, batchEndedLines, batchStatus, previewShare, conversion, isoDay, shareModeText, shortDay, takeBackAllText } from "./callOutreachWork";
import "./CallOutreach.css";
import WaitOverlay from "./WaitOverlay";

function useDetail(load, key) {
  const { showMessage } = useMessageBox();
  const { confirm, confirmBox } = useConfirmBox();
  const { user } = useGetSessionUser();
  const token = user?.token;
  const [data, setData] = useState(null);
  const [team, setTeam] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setError("");
    load(token, controller.signal)
      .then((result) => {
        setData(result);
        if (result.team) setTeam(result.team);
        else if (result.access?.canManage) {
          getCallOutreachTeam(token, controller.signal).then(setTeam).catch(() => setTeam([]));
        }
      })
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, key, reloadKey]);

  return {
    token, data, team, error, message, setError,
    onChanged: (text) => { setMessage(text); setReloadKey((k) => k + 1); },
    confirm, confirmBox,
    // "Take back all": every open contact of the batch / the person that the viewer assigned
    takeBackAll: async (target, name, count, rights) => {
      const { canTake, text } = takeBackAllText({ name, total: count, isBatch: !!target.batchId, ...rights });
      if (!canTake) {
        showMessage(text, MESSAGE_TYPES.INFO);
        return;
      }
      if (!(await confirm(text))) return;
      try {
        const result = await takeBackAllOpenContacts(target, token);
        setMessage(result.message);
        setReloadKey((k) => k + 1);
      } catch (takeError) {
        setError(takeError.message);
      }
    },
    dismiss: () => setMessage(""),
  };
}

function Shell({ title, subtitle, children, state }) {
  return (
    <div className="call-outreach">
      {state.confirmBox}
      <div className="co-shell co-shell-scroll">
        <header className="co-header">
          <Link className="co-back" to={REPORT_ROUTE}><ArrowLeft size={15} /> Outreach report</Link>
          <div className="co-heading">
            <div>
              <h1>{title}</h1>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
          </div>
        </header>
        {state.message ? (
          <div className="co-success" role="status">
            <span>{state.message}</span>
            <button type="button" onClick={state.dismiss} aria-label="Dismiss"><X size={16} /></button>
          </div>
        ) : null}
        {state.error ? <div className="co-error" role="alert">{state.error}</div> : null}
        {children}
      </div>
    </div>
  );
}

// Release V8: the same colour for the same meaning as the report's cards
const CARD_TONES = {
  "Contacts": "slate", "Called": "indigo", "To call": "blue", "Still to call": "blue", "Call back": "amber",
  "Not interested": "rose", "Not reachable": "stone", "Attempts used up": "orange",
  "Leads": "green", "Lead created": "green", "Conversion": "teal",
};

function Counts({ items }) {
  return (
    <div className="co-cards co-cards-small">
      {items.map(([label, value, good, note]) => (
        <div key={label} className={`co-card co-tone-${CARD_TONES[label] || (good ? "green" : "slate")}`}>
          <span>{label}</span><strong>{value}</strong>{note ? <small>{note}</small> : null}
        </div>
      ))}
    </div>
  );
}

/**
 * Release V8 (2026-12-19): someone joins an existing batch. The manager picks one of two:
 *   - give them contacts not given yet (only a batch handed out in batches of N has any), or
 *   - rebalance: move never-called open contacts from the others to them (from whoever has the most).
 * A preview card shows exactly how many everyone has now and after.
 */
/** Release V8 (2026-12-19): change the batch's name, call-by date and the note for the callers. */
function EditBatchDialog({ batch, token, onDone, onClose }) {
  const today = isoDay();
  const currentCallBy = batch.callBy ? String(batch.callBy).slice(0, 10) : "";
  const [name, setName] = useState(batch.batchName || "");
  const [callBy, setCallBy] = useState(currentCallBy);
  const [note, setNote] = useState(batch.note || "");
  const [applyToAll, setApplyToAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const problem = name.trim().length > 100 ? "The batch name can be at most 100 characters."
    : note.trim().length > MAX_NOTE_LENGTH ? `The note can be at most ${MAX_NOTE_LENGTH} characters.`
      : callBy && callBy !== currentCallBy && callBy < today ? "'Call by' cannot be in the past." : "";

  const save = async () => {
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError("");
    try {
      const result = await updateBatchCallByAndNote({
        batchId: batch.batchId, batchName: name.trim() || null, callBy: callBy || null, note: note.trim() || null, applyToAllOpen: applyToAll,
      }, token);
      onDone(result.message);
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  };

  return (
    <div className="co-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <WaitOverlay visible={saving} label="Saving..." />
      <div className="co-dialog co-editbatch" role="dialog" aria-modal="true" aria-labelledby="co-editbatch-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-editbatch-title">Edit batch</h2>
            <p>The callers see the call-by date and the note on My Calls.</p>
          </div>
          <button type="button" className="co-icon-button" onClick={onClose} disabled={saving} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="co-editbatch-body">
          <label className="co-field">
            <span>Batch name</span>
            <input type="text" value={name} maxLength={100} placeholder={`Batch ${batch.batchId}`} onChange={(event) => { setName(event.target.value); setError(""); }} />
          </label>
          <label className="co-field">
            <span>Call by</span>
            <div className="co-editbatch-date">
              <input type="date" value={callBy} min={currentCallBy && currentCallBy < today ? currentCallBy : today}
                onChange={(event) => { setCallBy(event.target.value); setError(""); }} />
              {callBy ? <button type="button" className="co-text-button" onClick={() => setCallBy("")}>No date</button> : null}
            </div>
          </label>
          <label className="co-check">
            <input type="checkbox" checked={applyToAll} onChange={(event) => setApplyToAll(event.target.checked)} />
            <span>Also for open contacts that were given their own date (when moved or given to someone)</span>
          </label>
          <label className="co-field">
            <span>Note for the callers <span className="co-sub">(what to say)</span></span>
            <textarea rows={3} value={note} maxLength={MAX_NOTE_LENGTH} placeholder="For example: offer the Kashmir summer package, 10% off till 31 Jan."
              onChange={(event) => { setNote(event.target.value); setError(""); }} />
            <span className="co-sub co-char-count">{note.length} / {MAX_NOTE_LENGTH}</span>
          </label>
          {error ? <p className="co-field-error" role="alert">{error}</p> : null}
        </div>
        <div className="co-dialog-foot">
          <button type="button" className="co-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="co-button-primary" onClick={save} disabled={saving}>Save</button>
        </div>
      </div>
    </div>
  );
}

function AddStaffDialog({ batch, contacts, team, token, onDone, onClose }) {
  const members = useMemo(() => new Set(String(batch.memberIds || "").toLowerCase().split(",").filter(Boolean)), [batch.memberIds]);
  const notIn = (team || []).filter((m) => !members.has(m.userId.toLowerCase()));
  const inBatch = (team || []).filter((m) => members.has(m.userId.toLowerCase()));
  const open = contacts.filter((c) => c.state === "todo" || c.state === "callback");
  const movableAll = contacts.filter((c) => c.state === "todo" && !c.lastCallAt && !(c.history || []).length);
  const holders = new Set(open.map((c) => c.assignedTo)).size;
  const evenShare = holders ? Math.floor(open.length / (holders + 1)) : 0;
  const nextBatch = batch.batchSize ? Math.min(batch.batchSize, batch.waiting) : batch.waiting;

  const [userId, setUserId] = useState("");
  const [mode, setMode] = useState(batch.waiting > 0 ? "waiting" : "rebalance");
  const [count, setCount] = useState(String(batch.waiting > 0 ? nextBatch : Math.min(evenShare, movableAll.length)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Contacts the picked person already holds can't move to themselves
  const movable = movableAll.filter((c) => String(c.assignedTo || "").toLowerCase() !== userId.toLowerCase()).length;
  const pick = (next) => {
    setMode(next);
    setCount(String(next === "waiting" ? nextBatch : Math.min(evenShare, movable)));
    setError("");
  };
  const max = mode === "waiting" ? batch.waiting : movable;
  const number = Math.floor(Number(count) || 0);
  const problem = !userId ? "Pick who to add."
    : number < 1 ? "Enter how many, 1 or more."
      : number > max ? `Only ${max} ${mode === "waiting" ? "are not given yet" : "can be moved (never called yet)"}.` : "";
  const pickedName = notIn.find((m) => m.userId === userId)?.name || "";
  const preview = previewShare({ contacts, memberIds: members, newUserId: userId, mode, count: problem ? 0 : number, waiting: batch.waiting });

  const save = async () => {
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError("");
    try {
      const result = await addStaffToBatch({ batchId: batch.batchId, userId, mode, count: number }, token);
      onDone(result.message);
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  };

  return (
    <div className="co-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <WaitOverlay visible={saving} label="Adding..." />
      <div className="co-dialog co-addstaff" role="dialog" aria-modal="true" aria-labelledby="co-addstaff-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-addstaff-title">Add staff to this batch</h2>
            <p>{batch.batchName} · {members.size} in the batch · {open.length} open, {batch.waiting} not given yet</p>
          </div>
          <button type="button" className="co-icon-button" onClick={onClose} disabled={saving} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="co-addstaff-grid">
          <div className="co-addstaff-left">
            <label className="co-field">
              <span>Who <span className="co-required">*</span></span>
              <select value={userId} onChange={(event) => { setUserId(event.target.value); setError(""); }}>
                <option value="">Pick someone…</option>
                <optgroup label="Not in this batch">
                  {notIn.map((m) => <option key={m.userId} value={m.userId}>{m.name}{m.pendingCalls ? ` · ${m.pendingCalls} pending` : ""}</option>)}
                </optgroup>
                {inBatch.length ? (
                  <optgroup label="Already in this batch">
                    {inBatch.map((m) => <option key={m.userId} value={m.userId} disabled>{m.name} · already in batch</option>)}
                  </optgroup>
                ) : null}
              </select>
            </label>
            <div className="co-field"><span>What do they get?</span></div>
            <label className={`co-option${mode === "waiting" ? " is-on" : ""}${batch.waiting ? "" : " is-off"}`}>
              <input type="radio" name="co-addstaff-mode" checked={mode === "waiting"} disabled={!batch.waiting} onChange={() => pick("waiting")} />
              <div>
                <strong>Contacts not given yet</strong>
                <span>{batch.waiting
                  ? `${batch.waiting} in this batch are waiting.${batch.shareMode === "batches" && !batch.stoppedAt ? " They also get more as they finish, like the others." : ""}`
                  : "None waiting: every contact in this batch is already with someone."}</span>
              </div>
            </label>
            <label className={`co-option${mode === "rebalance" ? " is-on" : ""}${movable ? "" : " is-off"}`}>
              <input type="radio" name="co-addstaff-mode" checked={mode === "rebalance"} disabled={!movable} onChange={() => pick("rebalance")} />
              <div>
                <strong>Share the others' contacts</strong>
                <span>{movable
                  ? `Moves never-called contacts from whoever has the most. An even share is ${evenShare}; ${movable} can move. Call history is untouched.`
                  : "Nothing to share: the others have called all their open contacts at least once."}</span>
              </div>
            </label>
            <label className="co-addstaff-count">
              How many <input type="number" min="1" max={max || 1} value={count} onChange={(event) => { setCount(event.target.value); setError(""); }} />
              <span className="co-sub">of {max}</span>
            </label>
            {error ? <p className="co-field-error" role="alert">{error}</p> : null}
          </div>

          <section className="co-preview" aria-label="How the contacts will be shared">
            <h3>How it will look</h3>
            <p>{userId
              ? `Open contacts per person, now and after adding ${pickedName}.`
              : "Open contacts per person now. Pick someone to see the change."}</p>
            {preview.rows.length ? (
              <table>
                <thead>
                  <tr><th>Staff</th><th className="co-num">Now</th><th className="co-num">Change</th><th className="co-num">After</th></tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.key} className={r.isNew ? "is-new" : undefined}>
                      <td>{r.isNew ? pickedName || r.name : r.name}{r.isNew ? <span className="co-tag">new</span> : !r.inBatch ? <span className="co-tag">not in batch</span> : null}</td>
                      <td className="co-num">{r.now}</td>
                      <td className={`co-num${r.change > 0 ? " co-delta-up" : r.change < 0 ? " co-delta-down" : ""}`}>{r.change > 0 ? `+${r.change}` : r.change < 0 ? r.change : "–"}</td>
                      <td className="co-num">{r.now + r.change}</td>
                    </tr>
                  ))}
                  {batch.waiting || preview.waitingAfter !== batch.waiting ? (
                    <tr className="is-waiting">
                      <td>Not given yet</td>
                      <td className="co-num">{batch.waiting}</td>
                      <td className="co-num">{preview.waitingAfter !== batch.waiting ? preview.waitingAfter - batch.waiting : "–"}</td>
                      <td className="co-num">{preview.waitingAfter}</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            ) : <p className="co-preview-empty">Nobody holds open contacts in this batch yet.</p>}
          </section>
        </div>
        <div className="co-dialog-foot">
          <button type="button" className="co-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="co-button-primary" onClick={save} disabled={saving || !max}>
            {userId && !problem ? `Add ${pickedName.split(" ")[0]} with ${number}` : "Add to batch"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OutreachBatchDetail() {
  const { batchId } = useParams();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const state = useDetail((token, signal) => getOutreachBatchContacts(batchId, token, signal), batchId);
  const batch = state.data?.batch;
  const today = isoDay();

  if (!state.token) return <Shell title="Batch" state={state}><p className="co-message">Please log in again.</p></Shell>;
  if (!batch) return <Shell title="Batch" state={state}><WaitOverlay visible={!state.error} /></Shell>;

  const status = batchStatus(batch);
  const stop = async () => {
    if (!(await state.confirm(`Stop handing out this batch? The ${batch.waiting} contacts not given yet go back to Not assigned.`))) return;
    try {
      state.onChanged((await stopBatchHandout(batch.batchId, state.token)).message);
    } catch (error) {
      state.setError(error.message);
    }
  };

  const subtitle = [
    `Assigned ${shortDay(batch.createdAt, today)} by ${batch.createdByName || batch.createdBy}`,
    shareModeText(batch),
    `to ${batch.staff || "—"}`,
    batch.maxTries ? `could not reach closes after ${batch.maxTries} tries` : "no could-not-reach limit",
    batch.maxAttempts ? `${batch.maxAttempts} call attempts` : "no call-attempt limit",
    batch.callBy ? `call by ${shortDay(batch.callBy, today)}` : "call-by date not set",
    // Release V8 (2026-12-21): who stopped it or took contacts back
    ...batchEndedLines(batch, today).filter((line) => line !== "Every contact called"),
  ].filter(Boolean).join(" · ");

  return (
    <Shell title={batch.batchName || `Batch ${batch.batchId}`} subtitle={subtitle} state={state}>
      {batch.note || (state.data.access?.canManage && batch.canChange) ? (
        <p className="co-callout co-callout-flat co-batch-note">
          <span>{batch.note ? <>Note for the callers: {batch.note}</> : <span className="co-sub">No note for the callers yet.</span>}</span>
          {state.data.access?.canManage && batch.canChange ? (
            <button type="button" className="co-text-button" onClick={() => setEditing(true)}>
              <Pencil size={13} /> {batch.note ? "Edit" : "Add a note"}
            </button>
          ) : null}
        </p>
      ) : null}
      <div className="co-detail-bar">
        <Counts items={[
          ["Contacts", batch.takenBack > 0 ? <>{batch.total} <span className="co-card-of">of {batch.total + batch.takenBack}</span></> : batch.total, false,
            batch.takenBack > 0 ? `${batch.takenBack} taken back` : null],
          ["Called", batch.called], ["Leads", batch.leads, true],
          ["Not interested", batch.notInterested], ["Still to call", batch.toCall + batch.waiting],
          ["Conversion", conversion(batch.leads, batch.called), true],
        ]} />
        <div className="co-detail-status">
          <span className={`co-pill co-pill-${status.tone}`}>{status.label}</span>
          {batch.canChange ? null : <span className="co-sub">Assigned by {batch.createdByName || batch.createdBy}: only they or someone above them can change it</span>}
          {state.data.access?.canManage && batch.canChange ? (
            <button type="button" className="co-button-secondary co-button-small" onClick={() => setEditing(true)}>
              <Pencil size={14} /> Call by &amp; note
            </button>
          ) : null}
          {state.data.access?.canManage && batch.canChange && batch.toCall + batch.waiting > 0 ? (
            <button type="button" className="co-button-secondary co-button-small" onClick={() => setAdding(true)}>
              <UserPlus size={14} /> Add staff
            </button>
          ) : null}
          {status.canStop && state.data.access?.canManage && batch.canChange ? (
            <button type="button" className="co-button-warn co-button-small" onClick={stop}
              title="Stops giving out more contacts. Not given yet go back to Not assigned; the staff keep the ones they already have.">Stop handing out</button>
          ) : null}
          {state.data.access?.canManage && batch.canChange && batch.toCall + batch.waiting > 0 ? (
            <button type="button" className="co-button-warn co-button-small"
              title="Every open contact goes back to Not assigned: not given yet and the ones on the staff's lists. Calls made stay in the history."
              onClick={() => state.takeBackAll({ batchId: batch.batchId }, batch.batchName || `Batch ${batch.batchId}`, batch.toCall + batch.waiting,
                { mine: batch.toCall + batch.waiting, others: "" })}>
              Take back all open ({batch.toCall + batch.waiting})
            </button>
          ) : null}
        </div>
      </div>
      {editing ? (
        <EditBatchDialog batch={batch} token={state.token}
          onDone={(text) => { setEditing(false); state.onChanged(text); }} onClose={() => setEditing(false)} />
      ) : null}
      {adding ? (
        <AddStaffDialog batch={batch} contacts={state.data.contacts} team={state.team} token={state.token}
          onDone={(text) => { setAdding(false); state.onChanged(text); }} onClose={() => setAdding(false)} />
      ) : null}
      <OutreachContactsTable token={state.token} contacts={state.data.contacts} team={state.team} batch={batch}
        canManage={!!state.data.access?.canManage && !!batch.canChange} showStaff onChanged={state.onChanged} onError={state.setError} />
    </Shell>
  );
}

export function OutreachStaffDetail() {
  const { userId } = useParams();
  const state = useDetail((token, signal) => getStaffMemberCalls(userId, token, signal), userId);
  const data = state.data;

  if (!state.token) return <Shell title="Staff" state={state}><p className="co-message">Please log in again.</p></Shell>;
  if (!data) return <Shell title="Staff" state={state}><WaitOverlay visible={!state.error} /></Shell>;

  const by = (s) => data.contacts.filter((c) => c.state === s).length;
  const called = data.contacts.filter((c) => c.lastCallAt || c.state === "lead").length;
  return (
    <Shell title={data.name || data.userId} subtitle={`${data.branch || ""}${data.branch ? " · " : ""}open contacts and those closed in the last 90 days`} state={state}>
      <div className="co-detail-bar">
        <Counts items={[
          ["To call", by("todo")], ["Call back", by("callback")], ["Lead created", by("lead"), true],
          ["Not interested", by("no")], ["Not reachable", by("nr")], ["Attempts used up", by("attempts")], ["Conversion", conversion(by("lead"), called), true],
        ]} />
        {data.access?.canManage && by("todo") + by("callback") > 0 ? (
          <div className="co-detail-status">
            <button type="button" className="co-button-warn co-button-small"
              onClick={() => {
                const open = data.contacts.filter((c) => c.state === "todo" || c.state === "callback");
                const others = [...new Set(open.filter((c) => !c.canChange).map((c) => c.assignedByName || c.assignedBy))].join(", ");
                state.takeBackAll({ staffUserId: data.userId }, data.name || data.userId, open.length,
                  { mine: open.filter((c) => c.canChange).length, others });
              }}>
              Take back all open ({by("todo") + by("callback")})
            </button>
          </div>
        ) : null}
      </div>
      <OutreachContactsTable token={state.token} contacts={data.contacts}
        team={(data.team || []).filter((m) => m.userId.toLowerCase() !== data.userId.toLowerCase())}
        canManage={!!data.access?.canManage} showStaff={false} onChanged={state.onChanged} onError={state.setError} />
    </Shell>
  );
}

const RESULT_TITLES = {
  all: "All contacts", open: "Still open", callback: "Call back", lead: "Lead created",
  no: "Not interested", nr: "Not reachable", attempts: "Attempts used up",
};

/** Every contact given in the period, across staff and batches, opened on one call result. Tick to give them to someone. */
export function OutreachResultsDetail() {
  const [params] = useSearchParams();
  const result = RESULT_TITLES[params.get("result")] ? params.get("result") : "all";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const state = useDetail((token, signal) => getContactsByCallResult({ from, to }, token, signal), `${from}|${to}`);
  const [staff, setStaff] = useState("");
  const [batch, setBatch] = useState("");
  const data = state.data;
  const today = isoDay();

  const options = useMemo(() => {
    const people = new Map();
    const batches = new Map();
    (data?.contacts || []).forEach((c) => {
      if (c.assignedTo) people.set(c.assignedTo, c.assignedToName || c.assignedTo);
      batches.set(String(c.batchId), c.batchName);
    });
    const byName = (a, b) => String(a[1]).localeCompare(String(b[1]));
    return { people: [...people].sort(byName), batches: [...batches].sort((a, b) => Number(b[0]) - Number(a[0])) };
  }, [data]);

  const period = from || to ? `${from ? shortDay(from, today) : "start"} to ${to ? shortDay(to, today) : "today"}` : "any time";
  if (!state.token) return <Shell title="Call results" state={state}><p className="co-message">Please log in again.</p></Shell>;
  if (!data) return <Shell title="Call results" state={state}><WaitOverlay visible={!state.error} /></Shell>;

  const shown = data.contacts.filter((c) => (!staff || c.assignedTo === staff) && (!batch || String(c.batchId) === batch));
  return (
    <Shell title={`Call results · ${RESULT_TITLES[result]}`} subtitle={`All staff and batches · contacts given ${period}`} state={state}>
      <div className="co-results-filters">
        <label className="co-field">
          <span>Staff</span>
          <select value={staff} onChange={(event) => setStaff(event.target.value)}>
            <option value="">Everyone</option>
            {options.people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="co-field">
          <span>Batch</span>
          <select value={batch} onChange={(event) => setBatch(event.target.value)}>
            <option value="">All batches</option>
            {options.batches.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        {staff || batch ? (
          <button type="button" className="co-text-button" onClick={() => { setStaff(""); setBatch(""); }}>Clear</button>
        ) : null}
        {data.truncated ? <span className="co-sub co-warn-text">Showing the latest {data.maxRows.toLocaleString("en-IN")}: pick a shorter period on the report to see the rest.</span> : null}
      </div>
      <OutreachContactsTable key={`${result}|${staff}|${batch}`} token={state.token} contacts={shown} team={data.team || []}
        canManage={!!data.access?.canManage} showStaff showBoth initialFilter={result}
        hint={<>Every contact given in this period, across all staff and batches. Tick contacts and use <strong>Give to</strong> to hand them to
          someone else: open ones move, and Not interested, Not reachable and Attempts used up start again with fresh counts.
          Lead created is final. Only whoever assigned a batch can change its contacts.</>}
        onChanged={state.onChanged} onError={state.setError} />
    </Shell>
  );
}
