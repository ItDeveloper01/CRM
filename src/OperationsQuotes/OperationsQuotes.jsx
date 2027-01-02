// Release V9 · Operations quote requests (2026-12-26): the requests of one vertical on the Operations dashboard.
// isTeam: the own team (permission ViewTeam) or all teams (ViewAll); else what was given to the user.
// The list is on the left and the conversation on the right (2026-12-28).
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Settings2, Shuffle } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { distributeUnassigned, getOperationsQuotes } from "../api/operationsQuoteApi";
import { useQuoteNews } from "../Notifications/notificationStore";
import { QuoteColumns, QuoteList, QuotePager } from "../QuoteRequests/QuoteColumns";
import DistributionSettings from "./DistributionSettings";
import OperationsConversation from "./OperationsConversation";
import { NOBODY, OPERATIONS_STATUS } from "./operationsQuoteRules";

const SEARCH_DELAY_MS = 400;
const NO_FILTERS = { search: "", status: "", assignedTo: "", team: "", page: 1 };
const control = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm";

function CountCard({ label, count, isActive, onClick }) {
  return (
    <button type="button" aria-pressed={isActive} onClick={onClick} className={`rounded-lg border px-3 py-2 text-left shadow-sm ${isActive ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:bg-gray-50"}`}>
      <span className="block text-xs text-slate-500">{label}</span>
      <span className="block text-xl font-semibold text-slate-900">{count}</span>
    </button>
  );
}

export default function OperationsQuotes({ isTeam, verticleId, verticalName, token }) {
  const { showMessage } = useMessageBox();
  const [searchText, setSearchText] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isWorking, setIsWorking] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const closeQuote = useCallback(() => setOpenId(null), []);
  const { unreadIds, newsKey } = useQuoteNews("operations");
  const closeSettings = useCallback(() => setShowSettings(false), []);

  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.search === searchText.trim() ? f : { ...f, search: searchText.trim(), page: 1 })), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    getOperationsQuotes(isTeam, verticleId, filters, token, controller.signal)
      .then(setResult)
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [isTeam, verticleId, filters, token, reloadKey, newsKey]);

  const show = (change) => { setOpenId(null); setFilters((f) => ({ ...f, status: "", assignedTo: "", ...change, page: 1 })); };
  const goTo = (page) => { setOpenId(null); setFilters((f) => ({ ...f, page })); };

  // Opening a new request makes it In progress: the row and the counts follow without loading the list again
  const onOpened = useCallback((id, status) => setResult((r) => {
    const row = r?.items.find((q) => q.id === id);
    if (!row || row.status === status) return r;
    const counts = r.statusCounts;
    return {
      ...r,
      items: r.items.map((q) => (q.id === id ? { ...q, status } : q)),
      statusCounts: { ...counts, [row.status]: (counts[row.status] || 1) - 1, [status]: (counts[status] || 0) + 1 },
    };
  }), []);

  const run = async (action) => {
    setIsWorking(true);
    try {
      const { message } = await action();
      showMessage(message, MESSAGE_TYPES.INFO);
    } catch (e) {
      showMessage(e.message, MESSAGE_TYPES.ERROR);
    } finally {
      setIsWorking(false);
      reload();
    }
  };

  const isFiltered = Boolean(filters.search || filters.status || filters.assignedTo);
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const all = result ? Object.values(result.statusCounts).reduce((sum, n) => sum + n, 0) : 0;
  const showsTeams = result?.teams?.length > 0;
  const rows = result?.items.map((q) => ({
    id: q.id,
    ftNumber: q.ftNumber,
    guestName: q.guestName,
    detail: [q.destination, `by ${q.requestedBy}`, isTeam && (q.assignedToName ? `with ${q.assignedToName}` : "unassigned"), showsTeams && q.teamName && `team of ${q.teamName}`].filter(Boolean).join(" · "),
    on: q.lastMessageOn,
    status: OPERATIONS_STATUS[q.status] || { label: q.status },
  })) || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">{isTeam ? "Quote requests received" : "My quote requests"}, {verticalName}</h2>
        <div className="flex flex-wrap gap-2">
          {isTeam && showsTeams && (
            <select aria-label="Team" value={filters.team} onChange={(e) => show({ team: e.target.value })} className={control}>
              <option value="">All teams</option>
              {result.teams.map((m) => <option key={m.userId} value={m.userId}>Team of {m.name}</option>)}
            </select>
          )}
          {result?.canAssign && (
              <button type="button" disabled={isWorking || !result?.unassigned} onClick={() => run(() => distributeUnassigned(verticleId, token))} className={`${control} inline-flex items-center gap-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50`}><Shuffle size={15} aria-hidden="true" /> Distribute unassigned</button>
          )}
          {result?.canManageDistribution && (
              <button type="button" onClick={() => setShowSettings(true)} className={`${control} inline-flex items-center gap-2 hover:bg-gray-50`}><Settings2 size={15} aria-hidden="true" /> Distribution settings</button>
          )}
          <button type="button" onClick={reload} disabled={isLoading} className={`${control} inline-flex items-center gap-2 hover:bg-gray-50`}><RefreshCw size={15} aria-hidden="true" /> Refresh</button>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!result && !error && <p className="text-sm text-gray-500">Loading the quote requests...</p>}

      {result && (
        <>
          {/* On a phone the open conversation takes the place of the counts too */}
          <div className={`${openId ? "hidden lg:grid" : "grid"} grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7`}>
            <CountCard label="All" count={all} isActive={!filters.status && !filters.assignedTo} onClick={() => show({})} />
            {isTeam && <CountCard label="Unassigned" count={result.unassigned} isActive={filters.assignedTo === NOBODY} onClick={() => show({ assignedTo: NOBODY })} />}
            {Object.entries(OPERATIONS_STATUS).map(([status, { label }]) => (
              <CountCard key={status} label={label} count={result.statusCounts[status] || 0} isActive={filters.status === status} onClick={() => show({ status })} />
            ))}
          </div>

          {isTeam && result.workload.length > 0 && (
            <div className={`${openId ? "hidden lg:block" : ""} rounded-lg border border-slate-200 bg-white p-3`}>
              <h3 className="mb-2 text-sm font-medium text-gray-700">Team workload</h3>
              <div className="flex flex-wrap gap-2">
                {result.workload.map((w) => (
                  <button key={w.userId} type="button" aria-pressed={filters.assignedTo === w.userId} onClick={() => show({ assignedTo: filters.assignedTo === w.userId ? "" : w.userId })} className={`rounded-lg border px-3 py-2 text-left text-sm ${filters.assignedTo === w.userId ? "border-blue-600 bg-blue-50" : "border-gray-200 hover:bg-gray-50"}`}>
                    <span className="block font-medium text-gray-800">{w.name}</span>
                    {w.teamName && <span className="block text-xs text-gray-500">Team of {w.teamName}</span>}
                    <span className="block text-xs text-gray-600">{w.open} open of {w.total}{w.isAvailable ? "" : ", not in the turns"}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <QuoteColumns isOnDashboard list={(
            <>
              <div className="border-b border-gray-200 p-2">
                <input type="search" aria-label="Search" placeholder="FT number or guest name" maxLength={100} value={searchText} onChange={(e) => setSearchText(e.target.value)} className={`${control} w-full`} />
              </div>
              {rows.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-600">
                  {isFiltered ? "No quote request matches." : isTeam ? `No quote request for ${verticalName} yet.` : "No quote request has been given to you yet."}
                </p>
              ) : <QuoteList rows={rows} openId={openId} unreadIds={unreadIds} onOpen={setOpenId} />}
              <QuotePager page={filters.page} pages={pages} isLoading={isLoading} onPage={goTo} />
            </>
          )}>
            {openId && <OperationsConversation key={openId} id={openId} token={token} onOpened={onOpened} onChanged={reload} onBack={closeQuote} />}
          </QuoteColumns>
        </>
      )}
      {showSettings && <DistributionSettings verticleId={verticleId} verticalName={verticalName} token={token} onClose={closeSettings} onSaved={reload} />}
    </div>
  );
}
