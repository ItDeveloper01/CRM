// Release V8 · Call Outreach: small pure helpers (tested in callOutreachHelpers.test.js)

export const SEGMENTS = [
  { key: "travelled", label: "Travelled with us", countKey: "travelled" },
  { key: "lost", label: "Lost leads", countKey: "lost" },
  { key: "postponed", label: "Postponed leads", countKey: "postponed" },
  { key: "never", label: "Never had a lead", countKey: "never" },
  { key: "open", label: "Open enquiries", countKey: "open" },
  { key: "all", label: "All contacts", countKey: "all" },
];


export const SORTS = [
  { key: "lastTrip", label: "Last trip (newest)" },
  { key: "trips", label: "Most trips" },
  { key: "lastLost", label: "Last lost (newest)" },
  { key: "lastPostponed", label: "Last postponed (newest)" },
  { key: "lastEnquiry", label: "Last enquiry (newest)" },
  { key: "name", label: "Name (A–Z)" },
  // 2026-12-21: also chosen by clicking the City / Home branch headings
  { key: "nameDesc", label: "Name (Z–A)" },
  { key: "enquiries", label: "Most enquiries" },
  { key: "enquiriesFewest", label: "Fewest enquiries" },
  { key: "lastTripOldest", label: "Last trip (oldest)" },
  { key: "lastLostOldest", label: "Last lost (oldest)" },
  { key: "lastPostponedOldest", label: "Last postponed (oldest)" },
  { key: "assignedNewest", label: "Assigned (newest)" },
  { key: "assignedOldest", label: "Assigned (oldest)" },
  { key: "city", label: "City (A–Z)" },
  { key: "cityDesc", label: "City (Z–A)" },
  { key: "branch", label: "Home branch (A–Z)" },
  { key: "branchDesc", label: "Home branch (Z–A)" },
];

export const NO_ENQUIRY_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "6 months" },
  { value: "365", label: "1 year" },
];

export const DEFAULT_FILTERS = {
  segment: "all",
  search: "",
  city: "",
  homeBranchId: "",
  categoryId: "", // CRMMaster.LeadCategoryMaster Id (choices from GetEnquiryTypesForFilter)
  minTrips: "",
  lastTripFrom: "",
  lastTripTo: "",
  lastLostFrom: "",
  lastLostTo: "",
  lastPostponedFrom: "",
  lastPostponedTo: "",
  noEnquiryForDays: "",
  assigned: "unassigned",
  lastResult: "any",
  sort: "lastEnquiry",
};

export const PAGE_SIZE = 50;

/** Release V8: how their last finished outreach ended (API: CallOutreachLastResultFilter). */
export const LAST_RESULT_OPTIONS = [
  { value: "any", label: "Any" },
  { value: "never", label: "Never called in outreach" },
  { value: "lead", label: "Lead created" },
  { value: "no", label: "Not interested" },
  { value: "nr", label: "Not reachable" },
  { value: "tries", label: "Attempts used up" },
];

export const ASSIGNED_OPTIONS = [
  { value: "unassigned", label: "Not assigned yet" },
  { value: "assigned", label: "Already assigned" },
  { value: "all", label: "All" },
];

/** Same limit as the API (CallOutreachService.MaxContactsPerAssign). */
export const MAX_CONTACTS_PER_ASSIGN = 5000;
// Longest note for the callers; the API checks the same limit (CallOutreachShareModes.MaxNoteLength)
export const MAX_NOTE_LENGTH = 200;

/** Quick picks for the batch size; any other number from 1 to 100 can be typed. */
export const BATCH_SIZES = [2, 3, 5, 10, 15, 20];
export const MIN_BATCH_SIZE = 1;
export const MAX_BATCH_SIZE = 100;

/** "Calls to make" filter in the assign window. */
export const CALL_LOAD_OPTIONS = [
  { value: "", label: "Any" },
  { value: "lt5", label: "Fewer than 5 pending" },
  { value: "5to10", label: "5 to 10 pending" },
  { value: "gt10", label: "More than 10 pending" },
];

/** "Leads made" filter in the assign window. */
export const LEADS_MADE_OPTIONS = [
  { value: "", label: "Any" },
  { value: "none", label: "None yet" },
  { value: "some", label: "1 or more" },
];

export const EMPTY_TEAM_FILTERS = { search: "", branch: "", reportsTo: "", load: "", leads: "" };

/** Does a team member match the assign window's filters? */
export function matchesTeamFilter(member, filters = EMPTY_TEAM_FILTERS) {
  if (!member) return false;
  const term = (filters.search || "").trim().toLowerCase();
  if (term) {
    const haystack = [member.name, member.userId, member.designation, member.branch, member.roles, member.departments, member.categories]
      .map((value) => (value || "").toLowerCase());
    if (!haystack.some((value) => value.includes(term))) return false;
  }
  if (filters.branch && (member.branch || "") !== filters.branch) return false;
  if (filters.reportsTo && (member.managerUserId || "").toLowerCase() !== filters.reportsTo.toLowerCase()) return false;

  const pending = Number(member.pendingCalls) || 0;
  if (filters.load === "lt5" && !(pending < 5)) return false;
  if (filters.load === "5to10" && !(pending >= 5 && pending <= 10)) return false;
  if (filters.load === "gt10" && !(pending > 10)) return false;

  const leads = Number(member.leadsMade) || 0;
  if (filters.leads === "none" && leads !== 0) return false;
  if (filters.leads === "some" && leads === 0) return false;
  return true;
}

/**
 * The team as a tree. The API sends it depth-first (a lead, then their team), with each
 * person's managerUserId. Someone whose manager is not in the list sits at the top.
 * Returns { parentOf: Map(id -> parent id | null), childrenOf: Map(id -> [ids]), levelOf: Map(id -> 0..) }.
 */
export function buildTeamTree(team) {
  const ids = new Set((team || []).map((member) => member.userId.toLowerCase()));
  const parentOf = new Map();
  const childrenOf = new Map();
  const levelOf = new Map();
  (team || []).forEach((member) => {
    const id = member.userId.toLowerCase();
    const parent = (member.managerUserId || "").toLowerCase();
    const parentId = ids.has(parent) && parent !== id ? parent : null;
    parentOf.set(id, parentId);
    levelOf.set(id, parentId ? (levelOf.get(parentId) ?? 0) + 1 : 0);
    if (parentId) {
      if (!childrenOf.has(parentId)) childrenOf.set(parentId, []);
      childrenOf.get(parentId).push(id);
    }
  });
  return { parentOf, childrenOf, levelOf };
}

/** Everyone below someone in the tree (ids, lower case). */
export function descendantsOf(id, childrenOf) {
  const result = [];
  const stack = [...(childrenOf.get(id) || [])];
  while (stack.length) {
    const next = stack.shift();
    result.push(next);
    stack.unshift(...(childrenOf.get(next) || []));
  }
  return result;
}

/** Free to assign: not with anyone and not waiting in a batch queue. */
export function isAssignable(person) {
  return !person?.assignmentStatus;
}

/**
 * How many contacts each picked person gets. Same rules as the API
 * (CallOutreachSharePlanner.cs), so the preview matches what really happens.
 *   people: [{ pendingCalls }] in the order picked
 *   mode: "equal" | "batches" | "custom" (one person: all to them)
 *   customCounts: the typed numbers, for "custom" (adds given, notAssigned, over)
 * Returns { counts: [n per person], waiting }.
 */
export function planShare({ total, people, mode, batchSize, evenOut, customCounts }) {
  const count = people?.length ?? 0;
  const counts = new Array(count).fill(0);
  const amount = Math.max(0, Number(total) || 0);
  if (count === 0 || amount === 0) return { counts, waiting: count === 0 ? amount : 0 };

  if (count === 1) {
    counts[0] = amount;
    return { counts, waiting: 0 };
  }

  if (mode === "custom") {
    // The numbers the manager typed; the rest stay unassigned, too many is an error
    const typed = people.map((_, i) => Math.max(0, Math.floor(Number(customCounts?.[i]) || 0)));
    const given = typed.reduce((sum, n) => sum + n, 0);
    return { counts: typed, waiting: 0, given, notAssigned: Math.max(0, amount - given), over: Math.max(0, given - amount) };
  }

  if (mode === "batches") {
    let remaining = amount;
    for (let i = 0; i < count && remaining > 0; i += 1) {
      counts[i] = Math.min(batchSize, remaining);
      remaining -= counts[i];
    }
    return { counts, waiting: remaining };
  }

  if (!evenOut) {
    for (let i = 0; i < count; i += 1) {
      counts[i] = Math.floor(amount / count) + (i < amount % count ? 1 : 0);
    }
    return { counts, waiting: 0 };
  }

  const pending = people.map((person) => Number(person.pendingCalls) || 0);
  for (let given = 0; given < amount; given += 1) {
    let next = 0;
    for (let i = 1; i < count; i += 1) {
      if (pending[i] + counts[i] < pending[next] + counts[next]) next = i;
    }
    counts[next] += 1;
  }
  return { counts, waiting: 0 };
}

/** The list filters as the assign request expects them (empty values left out, numbers as numbers). */
export function toAssignFilter(filters) {
  const result = {};
  Object.entries(filters || {}).forEach(([key, value]) => {
    const text = String(value ?? "").trim();
    if (text === "") return;
    result[key] = ["homeBranchId", "minTrips", "noEnquiryForDays"].includes(key) ? Number(text) : text;
  });
  return result;
}

/** "Ayush 5, Deepak 5 and Dipali 4" from the assign result. */
export function describeAssignResult(result) {
  if (!result) return "";
  const names = (result.people || [])
    .filter((person) => person.given > 0)
    .map((person) => `${(person.name || person.userId).split(" ")[0]} ${person.given}`);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || "";
  const parts = [`${countLabel(result.assigned, "contact")} assigned${list ? `: ${list}` : ""}.`];
  if (result.waiting) parts.push(`${result.waiting} more will follow in batches as they finish.`);
  if (result.skipped) parts.push(`${result.skipped} left out: already with someone.`);
  if (result.notAssigned) parts.push(`${result.notAssigned} not assigned: they stay in the list.`);
  return parts.join(" ");
}

/** Sort chosen when a quick filter is picked (the user can still change it). */
export const SEGMENT_DEFAULT_SORT = {
  travelled: "lastTrip",
  lost: "lastLost",
  postponed: "lastPostponed",
  open: "lastEnquiry",
  never: "name",
  all: "lastEnquiry",
};

/** "1 trip", "3 trips". */
export function countLabel(count, singular, plural = `${singular}s`) {
  const number = Number(count) || 0;
  return `${number.toLocaleString("en-IN")} ${number === 1 ? singular : plural}`;
}

/** "Title First Middle Last", skipping empty parts. */
export function fullName(person) {
  if (!person) return "";
  return [person.title, person.firstName, person.middleName, person.lastName]
    .map((part) => (part ?? "").toString().trim())
    .filter(Boolean)
    .join(" ");
}

/** "+91 98220 12345" style; leaves odd lengths as they are. */
export function formatPhone(countryCode, number) {
  const digits = (number ?? "").toString().trim();
  if (!digits) return "";
  const code = (countryCode ?? "").toString().trim() || "+91";
  const pretty = /^\d{10}$/.test(digits) ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
  return `${code} ${pretty}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "05 Feb 2025" from an ISO date or date-time; "" when empty or invalid. */
export function formatDate(value) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) return "";
  const [, year, month, day] = match;
  const monthName = MONTHS[Number(month) - 1];
  return monthName ? `${day} ${monthName} ${year}` : "";
}

/** "₹1,25,000" (Indian grouping); "" for empty or zero. */
export function formatAmount(value) {
  const number = Number(value);
  if (!number) return "";
  return `₹${Math.round(number).toLocaleString("en-IN")}`;
}

/** The status colours already used across the CRM (tailwind.config.js / Constants.js COLORS). */
export function statusTone(statusName) {
  switch ((statusName || "").toLowerCase()) {
    case "confirmed":
      return "confirmed";
    case "lost":
      return "lost";
    case "postponed":
      return "postponed";
    case "open":
      return "open";
    default:
      return "neutral";
  }
}

/** Query object for the API: the filters plus paging. */
export function toApiQuery(filters, page) {
  return {
    ...filters,
    page,
    pageSize: PAGE_SIZE,
  };
}

/** How many filters (besides the quick filter and sort) are in use, for the "Clear" button. */
export function activeFilterCount(filters) {
  const used = ["search", "city", "homeBranchId", "categoryId", "minTrips", "lastTripFrom", "lastTripTo", "lastLostFrom", "lastLostTo",
    "lastPostponedFrom", "lastPostponedTo", "noEnquiryForDays"]
    .filter((key) => String(filters?.[key] ?? "").trim() !== "").length;
  const assigned = filters?.assigned ?? DEFAULT_FILTERS.assigned;
  const lastResult = filters?.lastResult ?? DEFAULT_FILTERS.lastResult;
  return used + (assigned !== DEFAULT_FILTERS.assigned ? 1 : 0) + (lastResult !== DEFAULT_FILTERS.lastResult ? 1 : 0);
}
