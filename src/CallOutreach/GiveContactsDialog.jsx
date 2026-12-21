// Release V8 (2026-12-19) · Call Outreach: "Give to" window. Shows a table of who has how many open calls now,
// how many of the ticked contacts each person gets, and how many they will have after, so the manager can
// decide: all to one person, an even split, or their own numbers. Used by OutreachContactsTable.
import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { planGive, isoDay } from "./callOutreachWork";

const MODES = [
  { key: "one", label: "All to one person" },
  { key: "equal", label: "Split equally" },
  { key: "custom", label: "Choose numbers" },
];

export default function GiveContactsDialog({ ticked, team, batch, members, busy, onSave, onClose }) {
  const lower = (v) => String(v || "").toLowerCase();
  const today = isoDay();
  const teamById = useMemo(() => new Map((team || []).map((m) => [lower(m.userId), m])), [team]);
  const isMember = (userId) => members.has(lower(userId));

  // Rows: the batch's staff (on a batch page) and whoever holds a ticked contact; more can be added
  const baseIds = useMemo(() => {
    const list = [];
    const add = (id) => { if (id && !list.some((x) => lower(x) === lower(id))) list.push(id); };
    if (batch) members.forEach((id) => add(teamById.get(id)?.userId || id));
    ticked.forEach((c) => { if (c.state === "todo" || c.state === "callback") add(c.assignedTo); });
    return list;
  }, [batch, members, ticked, teamById]);
  const [extraIds, setExtraIds] = useState([]);
  const rowIds = [...baseIds, ...extraIds];
  const people = rowIds.map((id) => {
    const m = teamById.get(lower(id));
    const fromTicked = ticked.find((c) => lower(c.assignedTo) === lower(id));
    return { userId: m?.userId || id, name: m?.name || fromTicked?.assignedToName || id, openNow: m?.pendingCalls || 0, inTeam: !!m };
  });

  const [mode, setMode] = useState(batch && members.size > 1 ? "equal" : "one");
  const [one, setOne] = useState("");
  const [equal, setEqual] = useState(() => (batch ? [...members] : []));
  const [custom, setCustom] = useState({});
  const [join, setJoin] = useState({});
  const [dueOn, setDueOn] = useState("");

  const plan = planGive({ ticked, people, mode, chosen: mode === "one" ? one : equal, custom });
  const closed = ticked.filter((c) => c.state !== "todo" && c.state !== "callback").length;
  const others = (team || []).filter((m) => !rowIds.some((id) => lower(id) === lower(m.userId)));
  const notInTeam = plan.rows.some((r) => r.share > 0 && !r.inTeam);
  const problem = plan.problem || (notInTeam ? "Someone picked is not in your team: give their share to someone else." : "");

  const addPerson = (userId) => {
    if (!userId) return;
    setExtraIds((list) => [...list, userId]);
    if (mode === "one") setOne(userId);
    if (mode === "equal") setEqual((list) => [...list, userId]);
  };
  const toggleEqual = (userId) => setEqual((list) => (list.some((x) => lower(x) === lower(userId))
    ? list.filter((x) => lower(x) !== lower(userId)) : [...list, userId]));

  const save = () => {
    if (problem) return;
    onSave({
      assignmentIds: ticked.map((c) => c.assignmentId),
      splits: plan.splits.map((s) => ({ ...s, joinBatch: !!(batch && !isMember(s.userId) && join[lower(s.userId)]) })),
      joinBatchId: batch?.batchId,
      dueOn: dueOn || undefined,
    });
  };

  const totalNow = plan.rows.reduce((sum, r) => sum + r.openNow, 0);
  const totalAfter = plan.rows.reduce((sum, r) => sum + r.after, 0);

  return (
    <div className="co-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <div className="co-dialog co-addstaff co-give" role="dialog" aria-modal="true" aria-labelledby="co-give-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-give-title">Give {ticked.length} contact{ticked.length === 1 ? "" : "s"}</h2>
            <p>
              {ticked.length - closed} open{closed ? `, ${closed} closed (they start again with fresh attempt counts; earlier calls stay in the history)` : ""}.
              {" "}Open calls are everyone's open Call Outreach contacts.
            </p>
          </div>
          <button type="button" className="co-icon-button" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="co-give-body">
          <div className="co-give-modes" role="radiogroup" aria-label="How to give them">
            {MODES.map((m) => (
              <button key={m.key} type="button" role="radio" aria-checked={mode === m.key}
                className={`co-chip${mode === m.key ? " is-on" : ""}`} onClick={() => setMode(m.key)}>
                {m.label}
              </button>
            ))}
          </div>

          <div className="co-preview co-give-table">
            <table>
              <thead>
                <tr>
                  <th scope="col" className="co-give-pick">{mode === "one" ? "Pick" : mode === "equal" ? "Share" : "Gets"}</th>
                  <th scope="col">Staff</th>
                  <th scope="col" className="co-num">Open now</th>
                  {mode !== "custom" ? <th scope="col" className="co-num">Gets</th> : null}
                  <th scope="col" className="co-num">Change</th>
                  <th scope="col" className="co-num">After</th>
                  {batch ? <th scope="col" className="co-give-join">Add to batch</th> : null}
                </tr>
              </thead>
              <tbody>
                {plan.rows.map((r) => {
                  const key = lower(r.userId);
                  const member = isMember(r.userId);
                  return (
                    <tr key={key} className={r.share > 0 ? "is-new" : undefined}>
                      <td className="co-give-pick">
                        {mode === "one" ? (
                          <input type="radio" name="co-give-one" checked={lower(one) === key} disabled={!r.inTeam}
                            onChange={() => setOne(r.userId)} aria-label={`Give all to ${r.name}`} />
                        ) : mode === "equal" ? (
                          <input type="checkbox" checked={equal.some((x) => lower(x) === key)} disabled={!r.inTeam}
                            onChange={() => toggleEqual(r.userId)} aria-label={`Share with ${r.name}`} />
                        ) : (
                          <input type="number" min="0" max={ticked.length} value={custom[r.userId] ?? ""} placeholder="0" disabled={!r.inTeam}
                            onChange={(event) => setCustom((c) => ({ ...c, [r.userId]: event.target.value.replace(/[^0-9]/g, "") }))}
                            aria-label={`How many ${r.name} gets`} />
                        )}
                      </td>
                      <td>
                        {r.name}
                        {batch ? <span className="co-tag">{member ? "in batch" : "not in batch"}</span> : null}
                        {!r.inTeam ? <span className="co-tag">not in your team</span> : null}
                      </td>
                      <td className="co-num">{r.openNow}</td>
                      {mode !== "custom" ? <td className="co-num">{r.share || "–"}</td> : null}
                      <td className={`co-num${r.change > 0 ? " co-delta-up" : r.change < 0 ? " co-delta-down" : ""}`}>
                        {r.change > 0 ? `+${r.change}` : r.change < 0 ? r.change : "–"}
                      </td>
                      <td className="co-num"><strong>{r.after}</strong></td>
                      {batch ? (
                        <td className="co-give-join">
                          {member ? <span className="co-sub">–</span> : (
                            <input type="checkbox" checked={!!join[key]} disabled={r.share === 0}
                              onChange={(event) => setJoin((j) => ({ ...j, [key]: event.target.checked }))}
                              aria-label={`Add ${r.name} to the batch`}
                              title="They join the batch, and get more as it is handed out" />
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td><strong>Total</strong></td>
                  <td className="co-num">{totalNow}</td>
                  {mode !== "custom" ? <td className="co-num">{plan.given} of {ticked.length}</td> : null}
                  <td className="co-num">{mode === "custom" ? `${plan.given} of ${ticked.length}` : ""}</td>
                  <td className="co-num"><strong>{totalAfter}</strong></td>
                  {batch ? <td /> : null}
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="co-give-extra">
            <label className="co-field">
              <span>Add someone to the table</span>
              <select value="" onChange={(event) => addPerson(event.target.value)}>
                <option value="">Pick someone…</option>
                {batch ? (
                  <>
                    {others.some((m) => isMember(m.userId)) ? (
                      <optgroup label="In this batch">
                        {others.filter((m) => isMember(m.userId)).map((m) => <option key={m.userId} value={m.userId}>{m.name} · {m.pendingCalls || 0} open</option>)}
                      </optgroup>
                    ) : null}
                    <optgroup label="Not in this batch">
                      {others.filter((m) => !isMember(m.userId)).map((m) => <option key={m.userId} value={m.userId}>{m.name} · {m.pendingCalls || 0} open</option>)}
                    </optgroup>
                  </>
                ) : others.map((m) => <option key={m.userId} value={m.userId}>{m.name} · {m.pendingCalls || 0} open</option>)}
              </select>
            </label>
            <label className="co-field">
              <span>New call-by date <span className="co-sub">(optional)</span></span>
              <input type="date" value={dueOn} min={today} onChange={(event) => setDueOn(event.target.value)} />
            </label>
          </div>
          {problem ? <p className="co-field-error" role="alert">{problem}</p> : null}
        </div>

        <div className="co-dialog-foot">
          <button type="button" className="co-button-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="co-button-primary" onClick={save} disabled={busy || !!problem}>
            Give {ticked.length} contact{ticked.length === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </div>
  );
}
