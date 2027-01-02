// Release V9 · FIT quote requests (2026-12-26): every quote the user requested. Opened from the dashboard.
// Release V9: a second tab with those of the team, for people with that permission and somebody reporting to them;
// the list on the left and the conversation on the right (2026-12-28). ?lead= is the open one, so a link can open it.
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useGetSessionUser } from "../SessionContext";
import { getMyQuoteRequests, getMyQuoteTeam } from "../api/quoteRequestApi";
import { useQuoteNews } from "../Notifications/notificationStore";
import { QuoteColumns, QuoteList, QuotePager } from "./QuoteColumns";
import SalesConversation from "./SalesConversation";
import { QUOTE_STATUS } from "./quoteRequestRules";

const SEARCH_DELAY_MS = 400;
const NO_FILTERS = { search: "", tripType: "", status: "", requestedBy: "", isTeam: false, page: 1 };
const TABS = [{ isTeam: false, label: "My quotations" }, { isTeam: true, label: "My team's quotations" }];
const control = "rounded-lg border border-gray-300 px-3 py-2 text-sm";

export default function MyQuoteRequests() {
  const { user } = useGetSessionUser();
  const token = user?.token;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openLeadId = Number(searchParams.get("lead")) || null;
  const open = useCallback((id) => setSearchParams(id ? { lead: String(id) } : {}), [setSearchParams]);
  const [team, setTeam] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const { unreadIds, newsKey } = useQuoteNews("sales");
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.search === searchText.trim() ? f : { ...f, search: searchText.trim(), page: 1 })), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const controller = new AbortController();
    // Without the team only the second tab is missing
    getMyQuoteTeam(token, controller.signal).then((people) => setTeam(people || [])).catch(() => {});
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    getMyQuoteRequests(filters, token, controller.signal)
      .then(setResult)
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [filters, token, reloadKey, newsKey]);

  const setFilter = (name) => (e) => { const { value } = e.target; setFilters((f) => ({ ...f, [name]: value, page: 1 })); };
  const { isTeam } = filters;
  const selectTab = (nextIsTeam) => {
    if (nextIsTeam === isTeam) return;
    setResult(null);
    open(null);
    setFilters((f) => ({ ...f, isTeam: nextIsTeam, requestedBy: "", page: 1 }));
  };
  const isFiltered = Boolean(filters.search || filters.tripType || filters.status || filters.requestedBy);
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const rows = result?.items.map((q) => ({
    id: q.holidayLeadId,
    ftNumber: q.ftNumber,
    guestName: q.guestName,
    detail: [`FIT ${q.tripType}`, q.destination, isTeam && q.requestedBy].filter(Boolean).join(" · "),
    on: q.lastMessageOn,
    status: QUOTE_STATUS[q.status] || { label: q.status },
  }));

  const list = (
    <>
      <div className="space-y-2 border-b border-gray-200 p-2">
        <input type="search" aria-label="Search" placeholder="FT number or guest name" maxLength={100} value={searchText} onChange={(e) => setSearchText(e.target.value)} className={`${control} w-full`} />
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Type" value={filters.tripType} onChange={setFilter("tripType")} className={control}>
            <option value="">All types</option>
            <option value="Domestic">FIT Domestic</option>
            <option value="International">FIT International</option>
          </select>
          <select aria-label="Status" value={filters.status} onChange={setFilter("status")} className={control}>
            <option value="">All statuses</option>
            <option value="Requested">Requested</option>
            <option value="InProgress">In progress</option>
            <option value="QuestionSent">Question from Operations</option>
            <option value="QuoteReceived">Quote received</option>
            <option value="Failed">Email failed</option>
          </select>
        </div>
        {isTeam && (
          <select aria-label="Team member" value={filters.requestedBy} onChange={setFilter("requestedBy")} className={`${control} w-full`}>
            <option value="">Everyone in my team</option>
            {team.map((person) => <option key={person.userId} value={person.userId}>{person.name}</option>)}
          </select>
        )}
      </div>
      {error && <p role="alert" className="p-3 text-sm text-red-600">{error}</p>}
      {!result && !error && <p className="p-3 text-sm text-gray-500">Loading your quote requests...</p>}
      {rows?.length === 0 && !error && (
        <p className="p-6 text-center text-sm text-gray-600">
          {isFiltered ? "No quote request matches." : isTeam ? "Your team has not requested a quote yet." : "You have not requested a quote yet. Tick Request quote on a FIT lead and save it."}
        </p>
      )}
      {rows?.length > 0 && <QuoteList rows={rows} openId={openLeadId} unreadIds={unreadIds} onOpen={open} />}
      <QuotePager page={filters.page} pages={pages} isLoading={isLoading} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
    </>
  );

  return (
    <div className="space-y-3 rounded-lg bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Back to dashboard" onClick={() => navigate("/dashboard")} className="rounded-full p-2 hover:bg-gray-100"><ArrowLeft size={20} /></button>
          <h1 className="mr-4 text-xl font-semibold text-gray-800">My quote requests</h1>
          {team.length > 0 && TABS.map((tab) => (
            <button key={tab.label} type="button" aria-pressed={isTeam === tab.isTeam} onClick={() => selectTab(tab.isTeam)} className={`border-b-2 px-3 py-1.5 text-sm font-medium ${isTeam === tab.isTeam ? "border-blue-600 text-blue-700" : "border-transparent text-gray-600 hover:text-gray-900"}`}>{tab.label}</button>
          ))}
        </div>
        <button type="button" onClick={reload} disabled={isLoading} className={`${control} inline-flex items-center gap-2 hover:bg-gray-50`}><RefreshCw size={15} aria-hidden="true" /> Refresh</button>
      </div>
      <QuoteColumns list={list}>
        {openLeadId && <SalesConversation key={openLeadId} holidayLeadId={openLeadId} onChanged={reload} onBack={() => open(null)} />}
      </QuoteColumns>
    </div>
  );
}
