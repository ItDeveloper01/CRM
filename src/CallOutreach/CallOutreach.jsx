// Release V8 · Call Outreach (2026-12-17)
// Manager and above: find people to call, with quick filters (travelled with us,
// confirmed lost leads, never had a lead, open enquiries) and a filter bar.
// The server filters and pages (50 at a time), so the page stays fast with a large database.
// Tick people (or "select all matching") and assign them to staff: AssignDialog.jsx.
// Someone already assigned can't be ticked, so a contact is never with two people.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Filter, PhoneOutgoing, Search, X, ChevronLeft, ChevronRight, Plane, RotateCcw, UserPlus, SlidersHorizontal } from "lucide-react";
import AssignDialog from "./AssignDialog";
import { SortFilterHeader } from "../Dashboard/DashboardCommonComponents/BucketCard";
import { useGetSessionUser } from "../SessionContext";
import { getPhoneBookBranches } from "../api/phoneBookApi";
import {
  getCallOutreachCities,
  getEnquiryTypesForFilter,
  getCallOutreachContacts,
} from "../api/callOutreachApi";
import {
  activeFilterCount,
  ASSIGNED_OPTIONS,
  LAST_RESULT_OPTIONS,
  countLabel,
  describeAssignResult,
  isAssignable,
  MAX_CONTACTS_PER_ASSIGN,
  toAssignFilter,
  SEGMENT_DEFAULT_SORT,
  DEFAULT_FILTERS,
  formatDate,
  formatPhone,
  fullName,
  NO_ENQUIRY_OPTIONS,
  PAGE_SIZE,
  SEGMENTS,
  SORTS,
  toApiQuery,
} from "./callOutreachHelpers";
import "./CallOutreach.css";
import WaitOverlay from "./WaitOverlay";
import TravelsDialog from "./TravelsDialog";
import { STATES } from "./callOutreachWork";

const SEARCH_DELAY_MS = 350;

/** How this person's last finished outreach ended: who called, when, and why (Assign Contacts). */
function PastOutreach({ person, onOpen }) {
  const state = STATES[person.lastOutreachState] || STATES.no;
  const why = person.lastOutreachCompetitor ? `went with ${person.lastOutreachCompetitor}` : person.lastOutreachReason;
  return (
    <>
      <button type="button" className={`co-pill co-pill-${state.tone} co-pill-button`} onClick={onOpen}
        title="See every call made to this person in View travels">
        Called before: {state.label}
      </button>
      <div className="co-sub">{[person.lastOutreachByName, formatDate(person.lastOutreachOn)].filter(Boolean).join(" · ")}</div>
      {why ? <div className="co-sub">{why}</div> : null}
      {person.pastOutreachCount > 1 ? <div className="co-sub">{person.pastOutreachCount} outreaches in all</div> : null}
    </>
  );
}


/**
 * 2026-12-21: a date heading: the shared sort arrows plus a From / To date filter (the shared filter list
 * only does text and pick lists).
 */
function DateRangeHeader({ header, from, to, onChange }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const active = Boolean(from || to);
  return (
    <div className="co-date-head" ref={boxRef}>
      <SortFilterHeader {...header} showFilter={false} />
      <button type="button" className={`co-date-head-funnel${active ? " is-on" : ""}`} onClick={() => setOpen((v) => !v)}
        title={`Filter ${header.text}`} aria-label={`Filter ${header.text}`} aria-expanded={open}>
        <Filter size={13} />
      </button>
      {open ? (
        <div className="co-date-pop" role="dialog" aria-label={`Filter ${header.text}`}>
          <div className="co-date-pop-head">
            <strong>{header.text}</strong>
            {active ? <button type="button" className="co-text-button" onClick={() => onChange("", "")}>Clear</button> : null}
          </div>
          <label>From<input type="date" value={from || ""} max={to || undefined} onChange={(event) => onChange(event.target.value, to || "")} /></label>
          <label>To<input type="date" value={to || ""} min={from || undefined} onChange={(event) => onChange(from || "", event.target.value)} /></label>
        </div>
      ) : null}
    </div>
  );
}

// 2026-12-21: heading filters list what the column shows
const ENQUIRY_COLUMN_VALUES = [
  { value: "travelled", label: "Has trips (travelled with us)" },
  { value: "lost", label: "Has lost enquiries" },
  { value: "postponed", label: "Has postponed enquiries" },
  { value: "open", label: "Has open enquiries" },
  { value: "never", label: "No enquiries yet" },
];
const OUTREACH_COLUMN_VALUES = [
  { value: "a:unassigned", label: "Not assigned now" },
  { value: "a:assigned", label: "With staff or waiting for a batch" },
  { value: "r:never", label: "Never called in outreach" },
  ...LAST_RESULT_OPTIONS.filter((o) => !["any", "never"].includes(o.value))
    .map((o) => ({ value: `r:${o.value}`, label: `Called before: ${o.label}` })),
];

export default function CallOutreach() {
  const { user } = useGetSessionUser();
  const token = user?.token;

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchText, setSearchText] = useState("");
  // Phones: only Search shows until "Filters" is pressed, so the list keeps most of the screen
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [cities, setCities] = useState([]);
  const [enquiryTypes, setEnquiryTypes] = useState([]); // [{ id, name }] from LeadCategoryMaster
  const [branches, setBranches] = useState([]);
  const [travelsFor, setTravelsFor] = useState(null);
  // Ticked people (kept across pages), or "all matching these filters"
  const [selected, setSelected] = useState(() => new Map());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const pageCheckboxRef = useRef(null);

  // New filters = a new list, so the ticks start again
  useEffect(() => {
    setSelected(new Map());
    setSelectAllMatching(false);
  }, [filters]);

  // Search box waits until typing pauses
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => (current.search === searchText ? current : { ...current, search: searchText }));
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  // Lookups for the filter dropdowns (once)
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    getCallOutreachCities(token, controller.signal)
      .then((list) => setCities(Array.isArray(list) ? list : []))
      .catch(() => setCities([]));
    getEnquiryTypesForFilter(token, controller.signal)
      .then((list) => setEnquiryTypes(Array.isArray(list) ? list : []))
      .catch(() => setEnquiryTypes([]));
    getPhoneBookBranches(token, controller.signal)
      .then((list) => setBranches(Array.isArray(list) ? list : []))
      .catch(() => setBranches([]));
    return () => controller.abort();
  }, [token]);

  // The list: one request per filter/page change; an older request is cancelled
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    getCallOutreachContacts(toApiQuery(filters, page), token, controller.signal)
      .then((data) => setResult(data))
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [filters, page, token, reloadKey]);

  const updateFilter = useCallback((key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }, []);

  const chooseSegment = useCallback((segment) => {
    setFilters((current) => ({ ...current, segment, sort: SEGMENT_DEFAULT_SORT[segment] || current.sort }));
    setPage(1);
  }, []);

  const clearFilters = () => {
    setSearchText("");
    setFilters((current) => ({ ...DEFAULT_FILTERS, segment: current.segment, sort: current.sort }));
    setPage(1);
  };

  /**
   * 2026-12-21: sort + filter on every heading. The list is paged on the server, so a heading sets the same
   * Sort and filters as the panel (they stay in sync) instead of filtering one page.
   * sorts: { asc, desc, first } — the sort keys for each arrow, and which one the first click picks.
   */
  const columnHeader = ({ id, text, sorts, filter, wrap = false }) => {
    const direction = filters.sort === sorts.asc ? "asc" : filters.sort === sorts.desc ? "desc" : null;
    const other = sorts.first === "asc" ? "desc" : "asc";
    return {
      text,
      sortKey: id,
      filterKey: id,
      sortConfig: { key: direction ? id : null, direction: direction || "asc" },
      onSort: () => updateFilter("sort", direction === sorts.first ? sorts[other] : sorts[sorts.first]),
      filterValue: filter ? filter.value : [],
      onFilterChange: filter ? filter.onChange : () => {},
      onFilterClear: filter ? filter.onClear : () => {},
      filterType: filter ? filter.type || "select" : "select",
      filterOptions: filter ? filter.options || [] : [],
      showFilter: Boolean(filter),
      wrap,
    };
  };

  /** Outreach heading: the states the column shows (assigned or not, and how an earlier outreach ended). */
  const outreachCurrent = filters.lastResult && filters.lastResult !== "any" ? `r:${filters.lastResult}`
    : filters.assigned && filters.assigned !== "all" ? `a:${filters.assigned}` : "";
  const outreachFilter = {
    value: outreachCurrent ? [outreachCurrent] : [],
    options: OUTREACH_COLUMN_VALUES,
    onChange: (values) => {
      const list = Array.isArray(values) ? values.map(String) : [];
      const picked = list.find((value) => value !== outreachCurrent) ?? (list.includes(outreachCurrent) ? outreachCurrent : "");
      setFilters((current) => ({
        ...current,
        assigned: picked.startsWith("a:") ? picked.slice(2) : "all",
        lastResult: picked.startsWith("r:") ? picked.slice(2) : "any",
      }));
    },
    onClear: () => setFilters((current) => ({ ...current, assigned: "all", lastResult: "any" })),
  };

  /** A one-choice list filter on a panel field: ticking another item replaces the choice. */
  const pickOne = (key, options, emptyValue = "") => {
    const current = filters[key] && String(filters[key]) !== emptyValue ? String(filters[key]) : "";
    return {
      value: current ? [current] : [],
      options,
      onChange: (values) => {
        const list = Array.isArray(values) ? values.map(String) : [];
        const added = list.find((value) => value !== current);
        updateFilter(key, added ?? (list.includes(current) ? current : emptyValue));
      },
      onClear: () => updateFilter(key, emptyValue),
    };
  };

  const branchNameById = useMemo(() => {
    const map = new Map();
    branches.forEach((branch) => {
      const id = branch.id ?? branch.Id;
      const name = branch.branch || branch.branchName || branch.BranchName || branch.name;
      if (id !== undefined && id !== null) map.set(String(id), name);
    });
    return map;
  }, [branches]);

  const items = result?.items ?? [];
  const totalCount = result?.totalCount ?? 0;
  const counts = result?.counts ?? {};
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const firstRow = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastRow = Math.min(page * PAGE_SIZE, totalCount);
  const filtersInUse = activeFilterCount({ ...filters, search: searchText });
  // Release V8 (2026-12-19): every filter that differs from its default is highlighted
  const fieldSet = (key) => (String(filters[key] ?? "") !== String(DEFAULT_FILTERS[key] ?? "") ? " is-set" : "");

  // Ticking
  const assignableOnPage = items.filter(isAssignable);
  const tickedOnPage = assignableOnPage.filter((person) => selected.has(person.leadId)).length;
  const allOnPageTicked = assignableOnPage.length > 0 && tickedOnPage === assignableOnPage.length;
  const selectedCount = selectAllMatching ? totalCount : selected.size;
  const canSelectAllMatching = filters.assigned === "unassigned" && totalCount > selected.size;

  useEffect(() => {
    if (pageCheckboxRef.current) {
      pageCheckboxRef.current.indeterminate = !selectAllMatching && tickedOnPage > 0 && !allOnPageTicked;
    }
  }, [tickedOnPage, allOnPageTicked, selectAllMatching]);

  const togglePerson = (person) => {
    setSelectAllMatching(false);
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(person.leadId)) next.delete(person.leadId);
      else next.set(person.leadId, person);
      return next;
    });
  };

  const togglePage = () => {
    setSelectAllMatching(false);
    setSelected((current) => {
      const next = new Map(current);
      if (allOnPageTicked) assignableOnPage.forEach((person) => next.delete(person.leadId));
      else assignableOnPage.forEach((person) => next.set(person.leadId, person));
      return next;
    });
  };

  const clearSelection = () => {
    setSelected(new Map());
    setSelectAllMatching(false);
  };

  const segmentLabel = SEGMENTS.find((segment) => segment.key === filters.segment)?.label || "";
  const showPostponed = filters.segment === "postponed";
  const assignSubtitle = [segmentLabel, filters.city, selectAllMatching ? "all matching, not assigned yet" : null]
    .filter(Boolean)
    .join(" · ");

  const handleAssigned = (assignResult) => {
    setAssignOpen(false);
    setSuccessMessage(describeAssignResult(assignResult));
    clearSelection();
    setReloadKey((key) => key + 1);
  };

  if (!token) {
    return (
      <div className="call-outreach">
        <div className="co-shell"><p className="co-message">Please log in again to open Call Outreach.</p></div>
      </div>
    );
  }

  return (
    <div className="call-outreach">
      <WaitOverlay visible={isLoading} label="Loading contacts..." />
      <div className="co-shell">
        <header className="co-header">
          <div className="co-heading">
            <span className="co-brand-icon" aria-hidden="true"><PhoneOutgoing size={20} /></span>
            <div>
              <h1>Call Outreach</h1>
              <p>Find people to call: past travellers, lost leads and contacts who never enquired.</p>
            </div>
          </div>
        </header>

        <nav className="co-segments" aria-label="Quick filters">
          {SEGMENTS.map((segment) => {
            const isActive = filters.segment === segment.key;
            const count = counts[segment.countKey];
            return (
              <button
                key={segment.key}
                type="button"
                className={`co-segment${isActive ? " is-active" : ""} co-segment-${segment.key}`}
                aria-pressed={isActive}
                onClick={() => chooseSegment(segment.key)}
              >
                {segment.label}
                <span className="co-segment-count">{count === undefined ? "–" : count.toLocaleString("en-IN")}</span>
              </button>
            );
          })}
        </nav>

        <section className={`co-filters${filtersOpen ? " is-open" : ""}`} aria-label="Filters">
          <label className="co-field co-field-search">
            <span>Search</span>
            <span className="co-input-icon">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={searchText}
                placeholder="Name, phone or email"
                onChange={(event) => setSearchText(event.target.value)}
              />
            </span>
          </label>

          <button type="button" className="co-filters-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
            <SlidersHorizontal size={15} aria-hidden="true" /> {filtersOpen ? "Hide filters" : "Filters"}
            {filtersInUse ? <span className="co-segment-count">{filtersInUse}</span> : null}
          </button>

          <label className={`co-field${fieldSet("city")}`}>
            <span>City</span>
            <select value={filters.city} onChange={(event) => updateFilter("city", event.target.value)}>
              <option value="">All cities</option>
              {cities.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </label>

          <label className={`co-field${fieldSet("homeBranchId")}`}>
            <span>Home branch</span>
            <select value={filters.homeBranchId} onChange={(event) => updateFilter("homeBranchId", event.target.value)}>
              <option value="">All branches</option>
              {[...branchNameById.entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>

          <label className={`co-field${fieldSet("categoryId")}`}>
            <span>Enquiry type</span>
            <select value={filters.categoryId} onChange={(event) => updateFilter("categoryId", event.target.value)}>
              <option value="">Any type</option>
              {enquiryTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>

          <label className={`co-field co-field-narrow${fieldSet("minTrips")}`}>
            <span>Trips at least</span>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              value={filters.minTrips}
              placeholder="Any"
              onChange={(event) => updateFilter("minTrips", event.target.value.replace(/[^0-9]/g, ""))}
            />
          </label>

          <label className={`co-field${fieldSet("lastTripFrom")}`}>
            <span>Last trip from</span>
            <input type="date" value={filters.lastTripFrom} max={filters.lastTripTo || undefined}
              onChange={(event) => updateFilter("lastTripFrom", event.target.value)} />
          </label>

          <label className={`co-field${fieldSet("lastTripTo")}`}>
            <span>Last trip to</span>
            <input type="date" value={filters.lastTripTo} min={filters.lastTripFrom || undefined}
              onChange={(event) => updateFilter("lastTripTo", event.target.value)} />
          </label>

          <label className={`co-field${fieldSet("noEnquiryForDays")}`}>
            <span>No new enquiry in</span>
            <select value={filters.noEnquiryForDays} onChange={(event) => updateFilter("noEnquiryForDays", event.target.value)}>
              {NO_ENQUIRY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>

          <label className={`co-field${fieldSet("assigned")}`}>
            <span>Assigned</span>
            <select value={filters.assigned} onChange={(event) => updateFilter("assigned", event.target.value)}>
              {ASSIGNED_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>

          <label className={`co-field${fieldSet("lastResult")}`}>
            <span>Last call result</span>
            <select value={filters.lastResult || "any"} onChange={(event) => updateFilter("lastResult", event.target.value)}
              title="How their last finished Call Outreach ended">
              {LAST_RESULT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>

          <label className="co-field">
            <span>Sort by</span>
            <select value={filters.sort} onChange={(event) => updateFilter("sort", event.target.value)}>
              {SORTS.map((sort) => <option key={sort.key} value={sort.key}>{sort.label}</option>)}
            </select>
          </label>

          <button type="button" className="co-clear" onClick={clearFilters} disabled={filtersInUse === 0}>
            <RotateCcw size={14} aria-hidden="true" /> Clear{filtersInUse ? ` (${filtersInUse})` : ""}
          </button>
        </section>

        {/* One bar: the count, or what is ticked. Same place and height, so the table never jumps while ticking. */}
        {selectedCount === 0 ? (
          <div className="co-results-bar" aria-live="polite">
            <span>
              {isLoading && !result ? "Loading…" : (
                <><strong>{totalCount.toLocaleString("en-IN")}</strong> {totalCount === 1 ? "person" : "people"}{totalCount ? ` · showing ${firstRow}–${lastRow}` : ""}</>
              )}
            </span>
            {isLoading && result ? <span className="co-loading-dot">Updating…</span> : null}
          </div>
        ) : (
          <div className="co-results-bar co-selection-bar" aria-live="polite">
            <strong>
              {selectAllMatching
                ? `All ${totalCount.toLocaleString("en-IN")} matching selected`
                : `${selected.size.toLocaleString("en-IN")} selected`}
            </strong>
            {!selectAllMatching && allOnPageTicked && canSelectAllMatching ? (
              totalCount <= MAX_CONTACTS_PER_ASSIGN ? (
                <button type="button" className="co-text-button" onClick={() => setSelectAllMatching(true)}>
                  Select all {totalCount.toLocaleString("en-IN")} matching these filters
                </button>
              ) : (
                <span className="co-selection-note">
                  {totalCount.toLocaleString("en-IN")} match: narrow the filters to {MAX_CONTACTS_PER_ASSIGN.toLocaleString("en-IN")} or fewer to select them all
                </span>
              )
            ) : null}
            <button type="button" className="co-text-button is-quiet" onClick={clearSelection}>Clear</button>
            <button type="button" className="co-button-primary" onClick={() => setAssignOpen(true)}>
              <UserPlus size={16} aria-hidden="true" /> Assign {selectedCount.toLocaleString("en-IN")} to staff
            </button>
          </div>
        )}

        {successMessage ? (
          <div className="co-success" role="status">
            <span>{successMessage}</span>
            <button type="button" onClick={() => setSuccessMessage("")} aria-label="Dismiss"><X size={16} /></button>
          </div>
        ) : null}

        {error ? <div className="co-error" role="alert">{error}</div> : null}

        <div className="co-table-box">
          <table className="co-table co-list-table co-capsule-table">
            <thead>
              <tr>
                <th scope="col" className="co-check-cell">
                  <input
                    ref={pageCheckboxRef}
                    type="checkbox"
                    checked={selectAllMatching || allOnPageTicked}
                    disabled={assignableOnPage.length === 0}
                    onChange={togglePage}
                    aria-label="Select everyone on this page who is not assigned yet"
                  />
                </th>
                <th scope="col" className="co-serial">#</th>
                <th scope="col" style={{ width: "13rem" }}>
                  <SortFilterHeader {...columnHeader({
                    id: "name", text: "Contact", sorts: { asc: "name", desc: "nameDesc", first: "asc" },
                    filter: { type: "text", value: searchText, onChange: (value) => setSearchText(value || ""), onClear: () => setSearchText("") },
                  })} />
                </th>
                <th scope="col" style={{ width: "7.5rem" }}>
                  <SortFilterHeader {...columnHeader({
                    id: "city", text: "City", sorts: { asc: "city", desc: "cityDesc", first: "asc" },
                    filter: pickOne("city", cities.map((c) => ({ value: c, label: c }))),
                  })} />
                </th>
                <th scope="col" style={{ width: "7.5rem" }}>
                  <SortFilterHeader {...columnHeader({
                    id: "branch", text: "Home branch", wrap: true, sorts: { asc: "branch", desc: "branchDesc", first: "asc" },
                    filter: pickOne("homeBranchId", [...branchNameById.entries()].map(([value, label]) => ({ value, label }))),
                  })} />
                </th>
                <th scope="col" style={{ width: "8.5rem" }}>
                  <SortFilterHeader {...columnHeader({
                    id: "enquiries", text: "Enquiries", sorts: { asc: "enquiriesFewest", desc: "enquiries", first: "desc" },
                    filter: {
                      value: filters.segment && filters.segment !== "all" ? [filters.segment] : [],
                      options: ENQUIRY_COLUMN_VALUES,
                      onChange: (values) => {
                        const list = Array.isArray(values) ? values.map(String) : [];
                        chooseSegment(list.find((value) => value !== filters.segment) ?? (list.includes(filters.segment) ? filters.segment : "all"));
                      },
                      onClear: () => chooseSegment("all"),
                    },
                  })} />
                </th>
                <th scope="col" style={{ width: "10rem" }}>
                  <DateRangeHeader header={columnHeader({
                    id: "lastTrip", text: "Last confirmed trip", wrap: true, sorts: { asc: "lastTripOldest", desc: "lastTrip", first: "desc" },
                  })} from={filters.lastTripFrom} to={filters.lastTripTo}
                    onChange={(from, to) => setFilters((current) => ({ ...current, lastTripFrom: from, lastTripTo: to }))} />
                </th>
                <th scope="col" style={{ width: "8rem" }}>
                  {showPostponed ? (
                    <DateRangeHeader header={columnHeader({ id: "lastPostponed", text: "Last postponed", wrap: true, sorts: { asc: "lastPostponedOldest", desc: "lastPostponed", first: "desc" } })}
                      from={filters.lastPostponedFrom} to={filters.lastPostponedTo}
                      onChange={(from, to) => setFilters((current) => ({ ...current, lastPostponedFrom: from, lastPostponedTo: to }))} />
                  ) : (
                    <DateRangeHeader header={columnHeader({ id: "lastLost", text: "Last lost", wrap: true, sorts: { asc: "lastLostOldest", desc: "lastLost", first: "desc" } })}
                      from={filters.lastLostFrom} to={filters.lastLostTo}
                      onChange={(from, to) => setFilters((current) => ({ ...current, lastLostFrom: from, lastLostTo: to }))} />
                  )}
                </th>
                <th scope="col" style={{ width: "10.5rem" }}>
                  <SortFilterHeader {...columnHeader({
                    id: "outreach", text: "Outreach", sorts: { asc: "assignedOldest", desc: "assignedNewest", first: "desc" },
                    filter: outreachFilter,
                  })} />
                </th>
                <th scope="col" style={{ width: "10.5rem" }}><span className="co-visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((person, index) => {
                const assignable = isAssignable(person);
                const ticked = assignable && (selectAllMatching || selected.has(person.leadId));
                return (
                <tr key={person.leadId} className={ticked ? "is-selected" : !assignable ? "is-taken" : undefined}>
                  <td className="co-check-cell">
                    <input
                      type="checkbox"
                      checked={ticked}
                      disabled={!assignable || selectAllMatching}
                      onChange={() => togglePerson(person)}
                      aria-label={assignable ? `Select ${fullName(person)}` : `${fullName(person)} is already assigned`}
                      title={assignable ? undefined : "Already assigned: can be picked again once the call is logged"}
                    />
                  </td>
                  <td className="co-serial">{firstRow + index}.</td>
                  <td className="co-cap-main">
                    <div className="co-name">{fullName(person) || "(no name)"}</div>
                    <div className="co-sub">{formatPhone(person.mobileCountryCode, person.mobileNo)}</div>
                    {person.emailId ? <div className="co-sub co-ellipsis" title={person.emailId}>{person.emailId}</div> : null}
                  </td>
                  <td data-label="City">
                    <div>{person.city || "—"}</div>
                    {person.area ? <div className="co-sub">{person.area}</div> : null}
                  </td>
                  <td data-label="Home branch">{branchNameById.get(String(person.homeBranchId)) || <span className="co-sub">—</span>}</td>
                  <td className="co-cap-plain">
                    <div className="co-pills">
                      <span
                        className={`co-pill ${person.confirmedCount ? "co-pill-confirmed" : "co-pill-neutral"}`}
                        title="Confirmed (trips with us)"
                      >
                        {countLabel(person.confirmedCount, "trip")}
                      </span>
                      {person.lostCount ? <span className="co-pill co-pill-lost" title="Lost">{person.lostCount} lost</span> : null}
                      {person.openCount ? <span className="co-pill co-pill-open" title="Open">{person.openCount} open</span> : null}
                      {person.postponedCount ? <span className="co-pill co-pill-postponed" title="Postponed">{person.postponedCount} postponed</span> : null}
                    </div>
                    {person.totalEnquiries === 0 ? <div className="co-sub">No enquiries yet</div> : null}
                  </td>
                  <td data-label="Last trip">
                    {person.lastTripDate ? (
                      <>
                        <div>{formatDate(person.lastTripDate)}</div>
                        <div className="co-sub co-ellipsis" title={person.lastTripDestination || ""}>
                          {[person.lastTripCategory, person.lastTripDestination].filter(Boolean).join(" · ")}
                        </div>
                      </>
                    ) : <span className="co-muted">—</span>}
                  </td>
                  <td data-label={showPostponed ? "Last postponed" : "Last lost"}>{(showPostponed ? person.lastPostponedOn : person.lastLostOn) ? formatDate(showPostponed ? person.lastPostponedOn : person.lastLostOn) : <span className="co-muted">—</span>}</td>
                  <td data-label="Outreach">
                    {person.assignmentStatus === "Assigned" ? (
                      <>
                        <span className="co-assigned-tag">{person.assignedToName || person.assignedToUserId}</span>
                        <div className="co-sub">since {formatDate(person.assignedAt)}</div>
                      </>
                    ) : person.assignmentStatus === "Waiting" ? (
                      <span className="co-assigned-tag is-waiting">Waiting for a batch</span>
                    ) : person.pastOutreachCount ? (
                      <PastOutreach person={person} onOpen={() => setTravelsFor(person)} />
                    ) : <span className="co-muted">—</span>}
                  </td>
                  <td className="co-actions co-cap-side">
                    <button
                      type="button"
                      className="co-link-button"
                      onClick={() => setTravelsFor(person)}
                      disabled={person.totalEnquiries === 0}
                    >
                      <Plane size={14} aria-hidden="true" /> View travels
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          {!isLoading && !error && items.length === 0 ? (
            filters.assigned === "unassigned" ? (
              <p className="co-empty">
                No one here is free to assign: they may already be with staff.{" "}
                <button type="button" className="co-text-button" onClick={() => updateFilter("assigned", "all")}>
                  Show assigned ones too
                </button>
              </p>
            ) : (
              <p className="co-empty">No one matches these filters.</p>
            )
          ) : null}
        </div>

        <footer className="co-pager">
          <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || isLoading}>
            <ChevronLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span>Page {page} of {pageCount.toLocaleString("en-IN")}</span>
          <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount || isLoading}>
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </footer>
      </div>

      {travelsFor ? (
        <TravelsDialog person={travelsFor} token={token} onClose={() => setTravelsFor(null)} />
      ) : null}

      {assignOpen ? (
        <AssignDialog
          token={token}
          contactCount={selectedCount}
          target={selectAllMatching ? { selectAllMatching: toAssignFilter(filters) } : { leadIds: [...selected.keys()] }}
          subtitle={assignSubtitle}
          onClose={() => setAssignOpen(false)}
          onAssigned={handleAssigned}
        />
      ) : null}
    </div>
  );
}
