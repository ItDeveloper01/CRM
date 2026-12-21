// Release V8 · Competitor losses (2026-12-19): Master Settings › Competitors, "Possible duplicates".
// The system lists names that look like one company; a manager can Merge them (records move to the one
// kept, the other is switched off and its spelling still finds the kept one) or mark them Not the same.
// Nothing here is required: statistics stay right even if nobody opens it.
import { useCallback, useEffect, useState } from "react";
import useConfirmBox from "../CallOutreach/useConfirmBox";
import { MESSAGE_TYPES } from "../Constants";
import { useMessageBox } from "../Notification";
import { getPossibleDuplicateCompetitors, markCompetitorsAsDifferent, mergeDuplicateCompetitors } from "./competitorApi";
import "./Competitors.css";

const losses = (side) => `${side.losses} loss${side.losses === 1 ? "" : "es"}`;

export default function CompetitorDuplicates({ token, onChanged }) {
  const [pairs, setPairs] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const { confirm, confirmBox } = useConfirmBox();
  const { showMessage } = useMessageBox();

  const load = useCallback(async (signal) => {
    try {
      setLoadError("");
      setPairs(await getPossibleDuplicateCompetitors(token, signal));
    } catch (error) {
      if (error.name !== "AbortError") setLoadError(error.message);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [token, load]);

  const run = async (action) => {
    setBusy(true);
    try {
      const result = await action();
      showMessage(result?.message || "Done.", MESSAGE_TYPES.INFO);
      await load();
      onChanged?.();
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.WARNING);
    } finally {
      setBusy(false);
    }
  };

  // the manager picks which name stays; the other is switched off and its spelling finds the kept one
  const merge = async (keep, drop) => {
    const moves = drop.losses ? `Its ${losses(drop)} move to ${keep.name}, ` : "";
    const yes = await confirm(`Merge ${drop.name} into ${keep.name}? ${moves}${drop.name} is switched off, `
      + `and typing "${drop.name}" will find ${keep.name}.`);
    if (yes) run(() => mergeDuplicateCompetitors(drop.id, keep.id, token));
  };
  const notSame = (pair) => run(() => markCompetitorsAsDifferent(pair.first.id, pair.second.id, token));

  if (!pairs && !loadError) return null;
  return (
    <section className="cd-panel" aria-label="Possible duplicate competitors">
      <h3 className="cd-title">Possible duplicates{pairs?.length ? <span className="cd-count">{pairs.length}</span> : null}</h3>
      {loadError ? <p className="cp-error">{loadError}</p> : null}
      {pairs && !pairs.length ? <p className="cd-empty">None found: every name looks like a different company.</p> : null}
      {pairs?.length ? <p className="cd-hint">These names look like one company. Pick the name to keep: the other is switched off and its records move over.</p> : null}
      <ul className="cd-list">
        {(pairs || []).map((pair) => {
          const keep = pair.keepId === pair.second.id ? pair.second : pair.first;
          const drop = keep === pair.first ? pair.second : pair.first;
          return (
            <li key={`${pair.first.id}-${pair.second.id}`} className="cd-pair">
              <div className="cd-names">
                <span className="cd-name"><strong>{keep.name}</strong> <small>{losses(keep)}</small></span>
                <span className="cd-and">and</span>
                <span className="cd-name">
                  <strong>{drop.name}</strong> <small>{losses(drop)}</small>
                  {drop.addedAutomatically ? <em className="cd-auto">added automatically</em> : null}
                </span>
              </div>
              <div className="cd-buttons">
                <button type="button" className="cp-button is-primary" disabled={busy} onClick={() => merge(keep, drop)}>
                  Keep {keep.name}
                </button>
                <button type="button" className="cp-button" disabled={busy} onClick={() => merge(drop, keep)}>
                  Keep {drop.name}
                </button>
                <button type="button" className="cp-button" disabled={busy} onClick={() => notSame(pair)}>Not the same</button>
              </div>
            </li>
          );
        })}
      </ul>
      {confirmBox}
    </section>
  );
}
