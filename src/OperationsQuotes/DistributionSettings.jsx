// Release V9 · Operations quote requests (2026-12-26): how new requests are shared. In each vertical
// one set between the managers (managerId "") and one for the team of each manager (2026-12-28).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { getDistribution, saveDistribution } from "../api/operationsQuoteApi";
import { MAX_RATIO, SHARE_MODES, distributionWarning, isBetweenManagers, nextTurns } from "./operationsQuoteRules";

const PREVIEW_COUNT = 10;
const pad = (n) => String(n).padStart(2, "0");
const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const ratios = Array.from({ length: MAX_RATIO + 1 }, (_, i) => i);

export default function DistributionSettings({ verticleId, verticalName, token, onClose, onSaved }) {
  const { showMessage } = useMessageBox();
  const [managerId, setManagerId] = useState("");
  const [saved, setSaved] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    getDistribution(verticleId, managerId, token, controller.signal)
      .then((data) => { setSaved(data); setSettings(data); })
      .catch((e) => { if (e.name !== "AbortError") setLoadError(e.message); });
    return () => controller.abort();
  }, [verticleId, managerId, token]);

  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const update = (userId, change) =>
    setSettings((s) => ({ ...s, members: s.members.map((m) => (m.userId === userId ? { ...m, ...change } : m)) }));
  const move = (index, by) => setSettings((s) => {
    const members = [...s.members];
    [members[index], members[index + by]] = [members[index + by], members[index]];
    return { ...s, members };
  });

  const save = async () => {
    setIsSaving(true);
    try {
      await saveDistribution(settings, token);
      showMessage(`Distribution settings for ${verticalName}${isTop ? "" : `, team of ${teamName},`} saved. They are used from the next request on.`, MESSAGE_TYPES.INFO);
      onSaved();
      onClose();
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
      setIsSaving(false);
    }
  };

  const isTop = settings ? isBetweenManagers(settings) : false;
  const teamName = settings?.teams.find((t) => t.userId === settings.managerId)?.name || "";
  const mode = settings && SHARE_MODES.find((m) => m.value === settings.shareMode);
  const warning = settings ? distributionWarning(settings) : "";
  const turns = settings ? nextTurns(settings, saved, PREVIEW_COUNT) : [];
  const isChanged = JSON.stringify(settings) !== JSON.stringify(saved);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-3">
      <div role="dialog" aria-modal="true" aria-labelledby="distribution-title" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-lg">
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <h3 id="distribution-title" className="text-base font-semibold text-gray-800">Distribution settings, {verticalName}</h3>
          <button type="button" autoFocus onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm">
          {loadError && <p role="alert" className="text-red-600">{loadError}</p>}
          {!settings && !loadError && <p className="text-gray-500">Loading the settings...</p>}
          {settings && (
            <>
              {settings.teams.length + (settings.canShareBetweenManagers ? 1 : 0) > 1 && (
                <label className="flex flex-wrap items-center gap-2 text-gray-600">Settings for
                  <select value={settings.managerId} disabled={isChanged || isSaving} onChange={(e) => setManagerId(e.target.value)} className="rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-gray-900 disabled:bg-gray-100">
                    {settings.canShareBetweenManagers && <option value="">Between the managers</option>}
                    {settings.teams.map((t) => <option key={t.userId} value={t.userId}>Team of {t.name}</option>)}
                  </select>
                  {isChanged && <span>Save or cancel your changes to choose another.</span>}
                </label>
              )}
              <div>
                <div role="group" aria-label="How requests are shared" className="flex flex-wrap gap-2">
                  {SHARE_MODES.filter((m) => isTop || !m.isTopOnly).map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={settings.shareMode === value}
                      onClick={() => setSettings((s) => ({ ...s, shareMode: value }))}
                      className={`rounded-lg border px-3 py-2 font-medium ${settings.shareMode === value ? "border-blue-600 bg-blue-50 text-blue-700" : "border-gray-300 text-gray-600 hover:bg-gray-50"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-gray-600">{mode?.hint}</p>
              </div>

              {settings.members.length === 0 ? (
                <p className="text-gray-600">{isTop ? `No manager has an executive for ${verticalName} yet. Set the reporting manager of the executives on the user screen.` : "Nobody in this team yet. A team is the executives whose reporting manager is this manager; set it on the user screen."}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        {["Order", isTop ? "Manager" : "Executive", ...(isTop ? ["Team"] : []), ...(settings.shareMode === "Ratio" ? ["Ratio"] : []), "Gets requests", ...(isTop ? [] : ["Manager approval required"])].map((h) => (
                          <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {settings.members.map((m, i) => (
                        <tr key={m.userId} className="border-t border-gray-200">
                          <td className="whitespace-nowrap px-3 py-2">
                            <span className="inline-block w-5">{i + 1}</span>
                            <button type="button" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-gray-100 disabled:opacity-30"><ArrowUp size={15} /></button>
                            <button type="button" aria-label={`Move ${m.name} down`} disabled={i === settings.members.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-gray-100 disabled:opacity-30"><ArrowDown size={15} /></button>
                          </td>
                          <td className="px-3 py-2 text-gray-800">{m.name}</td>
                          {isTop && <td className="whitespace-nowrap px-3 py-2 text-gray-600">{m.teamSize} available</td>}
                          {settings.shareMode === "Ratio" && (
                            <td className="px-3 py-2">
                              <select aria-label={`Ratio for ${m.name}`} value={m.ratio} onChange={(e) => update(m.userId, { ratio: Number(e.target.value) })} className="rounded-md border border-gray-300 bg-white px-2 py-1">
                                {ratios.map((r) => <option key={r} value={r}>{r}</option>)}
                              </select>
                            </td>
                          )}
                          <td className="px-3 py-2">
                            <label className="inline-flex items-center gap-2">
                              <input type="checkbox" aria-label={`${m.name} gets requests`} checked={m.isAvailable} onChange={(e) => update(m.userId, { isAvailable: e.target.checked, backOn: null })} className="h-4 w-4" />
                              {m.isAvailable ? "Available" : "On leave"}
                            </label>
                            {!m.isAvailable && (
                              <label className="mt-1 flex items-center gap-2 text-gray-600">Back on
                                <input type="date" aria-label={`${m.name} is back on`} min={tomorrow()} value={m.backOn || ""} onChange={(e) => update(m.userId, { backOn: e.target.value || null })} className="rounded-md border border-gray-300 px-2 py-1" />
                              </label>
                            )}
                          </td>
                          {!isTop && <td className="px-3 py-2">
                            <label className="inline-flex items-center gap-2">
                              <input type="checkbox" aria-label={`Approve quotations of ${m.name}`} checked={m.requiresApproval} onChange={(e) => update(m.userId, { requiresApproval: e.target.checked })} className="h-4 w-4" />
                              {m.requiresApproval ? "Required" : "Not required"}
                            </label>
                          </td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {isTop && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={settings.keepTeams} onChange={(e) => setSettings((s) => ({ ...s, keepTeams: e.target.checked }))} className="h-4 w-4" />
                  Keep a team working while its manager is on leave
                </label>
              )}
              {isTop && settings.withoutManager?.length > 0 && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Without a reporting manager, so they get no automatic requests: {settings.withoutManager.join(", ")}. Set it on the user screen.</p>
              )}

              <div className="rounded-lg bg-gray-50 p-3">
                <p className="mb-2 text-gray-600">Next {PREVIEW_COUNT} requests go to</p>
                {turns.length > 0 ? (
                  <>
                    <ol className="flex flex-wrap gap-1.5">
                      {turns.map((m, i) => <li key={i} className="rounded border border-gray-200 bg-white px-2 py-0.5">{i + 1}. {m.name}</li>)}
                    </ol>
                    <p className="mt-2 text-gray-600">
                      {settings.members.map((m) => `${m.name}: ${turns.filter((t) => t.userId === m.userId).length}`).join(", ")}
                    </p>
                  </>
                ) : <p className="text-gray-800">{settings.shareMode === "Manual" ? "They wait until somebody assigns them." : "Nobody."}</p>}
              </div>
              {warning && <p role="alert" className="text-amber-800">{warning}</p>}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">Cancel</button>
          <button type="button" onClick={save} disabled={!settings || !isChanged || isSaving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
            {isSaving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
