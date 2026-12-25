// Release V8 · Call Outreach: "Assign to staff" window (2026-12-17)
// Left: the manager's team (everyone who reports to them, directly or through a lead),
// as a sortable list (default) or a collapsible tree, with filters (branch, reports to,
// pending calls, leads made). In the tree (like the leads screen user tree), the tick-box picks one person
// and the "Team" capsule picks or unpicks everyone under them.
// Right: how the contacts will be shared; the table scrolls, "Call by" and the note stay
// at the bottom.
//   One person picked  -> all go to them.
//   Several            -> "Equal split" (optionally evening out workload),
//                         "Batches" (1-100 at a time, the rest as they finish),
//                         or "Custom numbers" (the Gets column is editable).
// The preview uses planShare, the same counting rules as the API.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, List, ListTree, MapPin, Search, Users, X } from "lucide-react";
import { assignCallOutreach, getCallOutreachTeam } from "../api/callOutreachApi";
import WaitOverlay from "./WaitOverlay";
import {
  BATCH_SIZES,
  CALL_LOAD_OPTIONS,
  EMPTY_TEAM_FILTERS,
  LEADS_MADE_OPTIONS,
  MAX_BATCH_SIZE,
  MAX_NOTE_LENGTH,
  MIN_BATCH_SIZE,
  buildTeamTree,
  countLabel,
  descendantsOf,
  matchesTeamFilter,
  planShare,
} from "./callOutreachHelpers";

const todayIso = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const firstName = (name) => (name || "").split(" ")[0];
const keyOf = (member) => member.userId.toLowerCase();
const workArea = (member) => [member.departments, member.categories].filter(Boolean).join(" · ");
const PENDING_HELP = "Pending calls: contacts already given to this person in Call Outreach that they have not called yet.";

// Two limits per batch (the API allows 1-20 or no limit):
//  Could not reach: at this many the contact closes as Not reachable.
//  Call attempts (Interested, Call back later, Not interested): at this many a call back closes the contact.
const MAX_TRIES = 20;
const TRIES_OPTIONS = [
  { value: "1", label: "1 try" },
  { value: "2", label: "2 tries" },
  { value: "3", label: "3 tries (usual)" },
  { value: "5", label: "5 tries" },
  { value: "other", label: "Other…" },
  { value: "none", label: "No limit" },
];
const ATTEMPTS_OPTIONS = [
  { value: "3", label: "3 calls" },
  { value: "5", label: "5 calls (usual)" },
  { value: "8", label: "8 calls" },
  { value: "other", label: "Other…" },
  { value: "none", label: "No limit" },
];

/** One limit picker (Could not reach / Call attempts): a list, plus a number box for "Other…". */
function LimitField({ label, hint, options, choice, onChoice, other, onOther, invalid }) {
  return (
    <label className="co-field">
      <span title={hint}>{label}</span>
      <span className="co-tries-row">
        <select value={choice} onChange={(event) => onChoice(event.target.value)}>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        {choice === "other" ? (
          <input type="number" min={1} max={MAX_TRIES} value={other} aria-label={`${label}: number`}
            className={invalid ? "co-input-invalid" : undefined}
            onChange={(event) => onOther(event.target.value)} />
        ) : null}
      </span>
      {invalid ? <small className="co-field-error">1 to {MAX_TRIES}</small> : null}
    </label>
  );
}

/** "Travelled with us · Pune · 17 Dec" — what was picked plus today's date; the manager can change it. */
function suggestBatchName(subtitle, count) {
  const day = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const picked = (subtitle || "").trim() || `${count} contacts`;
  return `${picked} · ${day}`.slice(0, 100);
}

const SHARE_MODES = [
  { value: "equal", label: "Equal split", help: "Shuffled, then split as evenly as possible." },
  { value: "batches", label: "Batches", help: "A batch each now; the rest go out as people finish theirs." },
  { value: "custom", label: "Custom numbers", help: "Type how many each person gets. Any left over stay unassigned." },
];

const LIST_SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  branch: (a, b) => (a.branch || "").localeCompare(b.branch || "") || a.name.localeCompare(b.name),
  manager: (a, b) => (a.managerName || "").localeCompare(b.managerName || "") || a.name.localeCompare(b.name),
  pending: (a, b) => a.pendingCalls - b.pendingCalls || a.name.localeCompare(b.name),
  called: (a, b) => a.calledCount - b.calledCount || a.name.localeCompare(b.name),
  leads: (a, b) => a.leadsMade - b.leadsMade || a.name.localeCompare(b.name),
};

/**
 * contactCount: how many people are being assigned.
 * target: { leadIds: [...] } or { selectAllMatching: {...filters} }.
 * subtitle: what was picked ("Travelled with us · Pune").
 */
export default function AssignDialog({ token, contactCount, target, subtitle, onClose, onAssigned }) {
  const [team, setTeam] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState("list");
  const [filters, setFilters] = useState(EMPTY_TEAM_FILTERS);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [sort, setSort] = useState({ key: "name", desc: false });
  const [pickedKeys, setPickedKeys] = useState([]);
  const [shareMode, setShareMode] = useState("equal");
  const [batchSize, setBatchSize] = useState(3);
  const [batchText, setBatchText] = useState("");
  const [evenOut, setEvenOut] = useState(false);
  const [customCounts, setCustomCounts] = useState({});
  const [callBy, setCallBy] = useState("");
  const [note, setNote] = useState("");
  // Release V8 · step 3: batch name shown in the report and on staff lists; "could not reach" limit
  const [batchName, setBatchName] = useState(() => suggestBatchName(subtitle, contactCount));
  const [triesChoice, setTriesChoice] = useState("3");
  const [otherTries, setOtherTries] = useState("4");
  const [attemptsChoice, setAttemptsChoice] = useState("5");
  const [otherAttempts, setOtherAttempts] = useState("6");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const closeRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getCallOutreachTeam(token, controller.signal)
      .then((list) => setTeam(Array.isArray(list) ? list : []))
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError(error.message);
      });
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const members = useMemo(() => team || [], [team]);
  const tree = useMemo(() => buildTeamTree(members), [members]);
  const filtering = Object.values(filters).some((value) => String(value).trim() !== "");
  const matching = useMemo(() => members.filter((member) => matchesTeamFilter(member, filters)), [members, filters]);
  const matchingKeys = useMemo(() => new Set(matching.map(keyOf)), [matching]);

  const branchOptions = useMemo(
    () => [...new Set(members.map((member) => member.branch).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [members],
  );
  const managerOptions = useMemo(() => {
    const byId = new Map();
    members.forEach((member) => {
      if (member.managerUserId) byId.set(member.managerUserId.toLowerCase(), member.managerName || member.managerUserId);
    });
    return [...byId.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [members]);

  // Tree rows: when filtering, the matches plus the people above them (shown faded, for context)
  const treeRows = useMemo(() => {
    if (filtering) {
      const show = new Set();
      matching.forEach((member) => {
        let id = keyOf(member);
        while (id && !show.has(id)) {
          show.add(id);
          id = tree.parentOf.get(id);
        }
      });
      return members.filter((member) => show.has(keyOf(member)));
    }
    return members.filter((member) => {
      let parent = tree.parentOf.get(keyOf(member));
      while (parent) {
        if (collapsed.has(parent)) return false;
        parent = tree.parentOf.get(parent);
      }
      return true;
    });
  }, [filtering, matching, members, tree, collapsed]);

  const listRows = useMemo(() => {
    const rows = [...matching].sort(LIST_SORTS[sort.key]);
    return sort.desc ? rows.reverse() : rows;
  }, [matching, sort]);

  // Picked people keep the team's order (the server shares in this order too)
  const picked = useMemo(() => members.filter((member) => pickedKeys.includes(keyOf(member))), [members, pickedKeys]);
  const mode = picked.length > 1 ? shareMode : "single";
  const plan = planShare({
    total: contactCount,
    people: picked,
    mode,
    batchSize,
    evenOut,
    customCounts: picked.map((member) => customCounts[keyOf(member)]),
  });

  const clearError = () => setSaveError("");
  const togglePerson = (key) => {
    clearError();
    setPickedKeys((current) => (current.includes(key) ? current.filter((id) => id !== key) : [...current, key]));
  };
  const pickMany = (keys) => {
    clearError();
    setPickedKeys((current) => [...new Set([...current, ...keys])]);
  };
  const unpickMany = (keys) => {
    clearError();
    setPickedKeys((current) => current.filter((id) => !keys.includes(id)));
  };
  // Tree (same as the user tree on the leads screen): the tick-box picks the person only;
  // the "Team" capsule picks everyone below them, and unpicks them all when all are picked
  const toggleTeam = (key) => {
    const below = descendantsOf(key, tree.childrenOf);
    if (below.every((id) => pickedKeys.includes(id))) unpickMany(below);
    else pickMany(below);
  };
  const toggleCollapsed = (key) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const setFilter = (name, value) => setFilters((current) => ({ ...current, [name]: value }));

  // Custom numbers start from what "equal split" would give, then the manager edits them
  const startCustom = (overrides = {}) => {
    const base = shareMode === "custom" ? null : planShare({ total: contactCount, people: picked, mode: "equal", evenOut });
    setCustomCounts((current) => {
      const next = { ...current };
      picked.forEach((member, index) => {
        const key = keyOf(member);
        if (base) next[key] = String(base.counts[index]);
        else if (next[key] === undefined) next[key] = "0";
      });
      return { ...next, ...overrides };
    });
    setShareMode("custom");
    clearError();
  };
  const chooseMode = (value) => {
    if (value === "custom") startCustom();
    else {
      setShareMode(value);
      clearError();
    }
  };
  const editCount = (member, value) => startCustom({ [keyOf(member)]: value.replace(/[^\d]/g, "").slice(0, 5) });

  const pickBatchSize = (size) => {
    setBatchSize(size);
    setBatchText("");
    clearError();
  };
  const typeBatchSize = (text) => {
    const clean = text.replace(/[^\d]/g, "").slice(0, 3);
    setBatchText(clean);
    const number = Number(clean);
    if (number >= MIN_BATCH_SIZE && number <= MAX_BATCH_SIZE) setBatchSize(number);
  };
  const batchTextInvalid = batchText !== "" && !(Number(batchText) >= MIN_BATCH_SIZE && Number(batchText) <= MAX_BATCH_SIZE);

  const customProblem = mode === "custom" && (plan.over > 0 ? "too-many" : plan.given === 0 ? "none" : "");
  // 0 = no limit
  const maxTries = triesChoice === "none" ? 0 : triesChoice === "other" ? Number(otherTries) : Number(triesChoice);
  const triesInvalid = triesChoice === "other" && !(Number.isInteger(maxTries) && maxTries >= 1 && maxTries <= MAX_TRIES);
  const maxAttempts = attemptsChoice === "none" ? 0 : attemptsChoice === "other" ? Number(otherAttempts) : Number(attemptsChoice);
  const attemptsInvalid = attemptsChoice === "other" && !(Number.isInteger(maxAttempts) && maxAttempts >= 1 && maxAttempts <= MAX_TRIES);
  const canAssign = picked.length > 0 && !saving && !customProblem && !(mode === "batches" && batchTextInvalid) && !triesInvalid && !attemptsInvalid;

  const submit = async () => {
    if (!canAssign) return;
    setSaving(true);
    clearError();
    try {
      const result = await assignCallOutreach(
        {
          ...target,
          userIds: picked.map((member) => member.userId),
          shareMode: picked.length > 1 ? shareMode : undefined,
          batchSize: mode === "batches" ? batchSize : undefined,
          counts: mode === "custom" ? plan.counts : undefined,
          evenOutWorkload: mode === "equal" ? evenOut : false,
          callBy: callBy || undefined,
          note: note.trim() || undefined,
          batchName: batchName.trim() || undefined,
          maxTries: maxTries,
          maxAttempts: maxAttempts,
        },
        token,
      );
      onAssigned(result);
    } catch (error) {
      setSaveError(error.message);
      setSaving(false);
    }
  };

  const assignLabel =
    picked.length === 0
      ? "Pick someone to assign to"
      : picked.length === 1
        ? `Assign ${contactCount.toLocaleString("en-IN")} to ${firstName(picked[0].name)}`
        : mode === "batches" && plan.waiting > 0
          ? `Start: ${batchSize} each to ${picked.length} people`
          : mode === "custom"
            ? `Assign ${plan.given.toLocaleString("en-IN")} to ${picked.length} people`
            : `Assign ${contactCount.toLocaleString("en-IN")} to ${picked.length} people`;
  // Batches only help when some contacts are left to wait; otherwise someone may even get none
  const batchesTooBig = mode === "batches" && plan.waiting === 0 && plan.counts.some((n) => n === 0);

  const shownKeys = (view === "tree" ? treeRows.filter((member) => matchingKeys.has(keyOf(member))) : listRows).map(keyOf);
  const shownNotPicked = shownKeys.filter((key) => !pickedKeys.includes(key));
  const allShownPicked = shownKeys.length > 0 && shownNotPicked.length === 0;

  const sortHeader = (key, label, className = "", title = undefined) => (
    <th scope="col" className={className} title={title} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className="co-sort-button" onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }))}>
        {label}
        {sort.key === key ? (sort.desc ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />) : null}
      </button>
    </th>
  );

  return (
    <div className="co-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <WaitOverlay visible={saving} label="Assigning..." />
      <div className="co-dialog co-assign" role="dialog" aria-modal="true" aria-labelledby="co-assign-title">
        <div className="co-dialog-head">
          <div>
            <h2 id="co-assign-title">Assign {countLabel(contactCount, "contact")}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button ref={closeRef} type="button" className="co-icon-button" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="co-assign-body">
          {/* ---------------- Left: the team ---------------- */}
          <section className="co-assign-team" aria-labelledby="co-team-title">
            <div className="co-assign-team-head">
              <h3 id="co-team-title">
                Your team {team ? <span className="co-sub">· {countLabel(members.length, "person", "people")}</span> : null}
              </h3>
              <div className="co-view-toggle" role="group" aria-label="Show the team as">
                <button type="button" className={view === "list" ? "is-on" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}>
                  <List size={15} aria-hidden="true" /> List
                </button>
                <button type="button" className={view === "tree" ? "is-on" : ""} aria-pressed={view === "tree"} onClick={() => setView("tree")}>
                  <ListTree size={15} aria-hidden="true" /> Tree
                </button>
              </div>
            </div>

            <div className="co-team-filters">
              <label className="co-input-icon co-team-search">
                <span className="co-visually-hidden">Search your team</span>
                <Search size={15} aria-hidden="true" />
                <input type="search" value={filters.search} placeholder="Search name, role, category"
                  onChange={(event) => setFilter("search", event.target.value)} />
              </label>
              <label className="co-field">
                <span>Branch</span>
                <select value={filters.branch} onChange={(event) => setFilter("branch", event.target.value)}>
                  <option value="">All branches</option>
                  {branchOptions.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
                </select>
              </label>
              <label className="co-field">
                <span>Reports to</span>
                <select value={filters.reportsTo} onChange={(event) => setFilter("reportsTo", event.target.value)}>
                  <option value="">Anyone</option>
                  {managerOptions.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
                </select>
              </label>
              <label className="co-field" title={PENDING_HELP}>
                <span>Pending calls (not called yet)</span>
                <select value={filters.load} onChange={(event) => setFilter("load", event.target.value)}>
                  {CALL_LOAD_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="co-field">
                <span>Leads made</span>
                <select value={filters.leads} onChange={(event) => setFilter("leads", event.target.value)}>
                  {LEADS_MADE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>

            <div className="co-team-tools">
              <span>
                <strong>{picked.length}</strong> picked
                {filtering ? <> · {countLabel(matching.length, "match", "matches")}</> : null}
              </span>
              {filtering ? <button type="button" className="co-text-button" onClick={() => setFilters(EMPTY_TEAM_FILTERS)}>Clear filters</button> : null}
              {view === "tree" && !filtering ? (
                <>
                  <button type="button" className="co-text-button" onClick={() => setCollapsed(new Set())}>Expand all</button>
                  <button type="button" className="co-text-button" onClick={() => setCollapsed(new Set(tree.childrenOf.keys()))}>Collapse all</button>
                </>
              ) : null}
              <span className="co-team-tools-end">
                {shownNotPicked.length ? (
                  <button type="button" className="co-text-button" onClick={() => pickMany(shownNotPicked)}>
                    Pick all shown ({shownNotPicked.length})
                  </button>
                ) : null}
                {picked.length ? <button type="button" className="co-text-button" onClick={() => setPickedKeys([])}>Clear picks</button> : null}
              </span>
            </div>

            {loadError ? <div className="co-error co-error-inline" role="alert">{loadError}</div> : null}
            {!team && !loadError ? <p className="co-message">Loading your team…</p> : null}
            {team && members.length === 0 ? (
              <p className="co-message">No one reports to you yet, so there is no one to assign to.</p>
            ) : null}
            {team && members.length > 0 && matching.length === 0 ? (
              <p className="co-message">No one in your team matches these filters.</p>
            ) : null}

            {view === "list" && matching.length > 0 ? (
              <div className="co-team-list co-team-table">
                <table className="co-table co-compact-table co-capsule-table">
                  <colgroup>
                    <col style={{ width: "2.2rem" }} />
                    <col style={{ width: "2.2rem" }} />
                    <col style={{ width: "27%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "20%" }} />
                    <col style={{ width: "17%" }} />
                    <col style={{ width: "4.6rem" }} />
                    <col style={{ width: "4rem" }} />
                    <col style={{ width: "4rem" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="co-check-cell">
                        <input type="checkbox" checked={allShownPicked} aria-label="Pick everyone shown"
                          onChange={() => (allShownPicked ? unpickMany(shownKeys) : pickMany(shownNotPicked))} />
                      </th>
                      <th scope="col" className="co-serial">#</th>
                      {sortHeader("name", "Name")}
                      {sortHeader("branch", "Branch")}
                      <th scope="col">Role</th>
                      {sortHeader("manager", "Reports to")}
                      {sortHeader("pending", "Pending", "co-num", PENDING_HELP)}
                      {sortHeader("called", "Called", "co-num", "Contacts they have called so far")}
                      {sortHeader("leads", "Leads", "co-num", "Calls that became a lead")}
                    </tr>
                  </thead>
                  <tbody>
                    {listRows.map((member, index) => {
                      const key = keyOf(member);
                      const checked = pickedKeys.includes(key);
                      const area = workArea(member);
                      return (
                        <tr key={key} className={checked ? "is-selected" : ""} onClick={(event) => { if (event.target.tagName !== "INPUT") togglePerson(key); }}>
                          <td className="co-check-cell">
                            <input type="checkbox" checked={checked} aria-label={`Pick ${member.name}`} onChange={() => togglePerson(key)} />
                          </td>
                          <td className="co-serial">{index + 1}.</td>
                          <td className="co-cut co-cap-main" title={[member.name, member.designation].filter(Boolean).join(" · ")}>
                            <span className="co-name">{member.name}</span>
                            {member.designation ? <span className="co-sub co-inline-sub"> · {member.designation}</span> : null}
                          </td>
                          <td className="co-cut" data-label="Branch" title={member.branch || ""}>{member.branch || "—"}</td>
                          <td className="co-cut" data-label="Role" title={[member.roles, area].filter(Boolean).join(" · ")}>
                            {member.roles || "—"}
                            {area ? <span className="co-sub co-inline-sub"> · {area}</span> : null}
                          </td>
                          <td className="co-cut" data-label="Reports to" title={member.managerName || member.managerUserId}>{member.managerName || member.managerUserId}</td>
                          <td className="co-num" data-label="Pending">{member.pendingCalls}</td>
                          <td className="co-num" data-label="Called">{member.calledCount}</td>
                          <td className="co-num" data-label="Leads">{member.leadsMade}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            {view === "tree" && matching.length > 0 ? (
              <>
                <p className="co-tree-help">Tick a person to pick them. Click “Team” to pick everyone under them; click it again to unpick them all. Hover a name for details.</p>
                <ul className="co-team-list co-team-tree" aria-label="Your team">
                  {treeRows.map((member) => {
                    const key = keyOf(member);
                    const kids = tree.childrenOf.get(key) || [];
                    const below = descendantsOf(key, tree.childrenOf);
                    const checked = pickedKeys.includes(key);
                    const teamPicked = below.length > 0 && below.every((id) => pickedKeys.includes(id));
                    const isOpen = filtering || !collapsed.has(key);
                    const context = filtering && !matchingKeys.has(key);
                    const area = workArea(member);
                    return (
                      <li key={key} className={`${context ? "is-context" : ""}${checked ? " is-picked" : ""}`}
                        style={{ "--level": tree.levelOf.get(key) || 0 }}
                        title={[member.name, member.designation, member.branch, member.roles, area,
                          `Reports to ${member.managerName || member.managerUserId}`, `${member.pendingCalls} pending calls`,
                          `${member.leadsMade} leads made`].filter(Boolean).join("\n")}>
                        {kids.length && !filtering ? (
                          <button type="button" className="co-tree-toggle" aria-expanded={isOpen}
                            aria-label={`${isOpen ? "Collapse" : "Expand"} ${member.name}'s team`} onClick={() => toggleCollapsed(key)}>
                            {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </button>
                        ) : <span className="co-tree-toggle" aria-hidden="true" />}
                        <label className="co-tree-row">
                          <input type="checkbox" checked={checked} aria-label={`Pick ${member.name}`} onChange={() => togglePerson(key)} />
                          <span className="co-tree-name">{member.name}</span>
                          {below.length && !filtering ? (
                            <button
                              type="button"
                              className={`co-cap co-cap-team${teamPicked ? " is-on" : ""}`}
                              aria-pressed={teamPicked}
                              title={teamPicked ? "Deselect the whole team" : "Select the whole team"}
                              onClick={(event) => { event.preventDefault(); event.stopPropagation(); toggleTeam(key); }}
                            >
                              <Users size={10} aria-hidden="true" /> Team {below.length}{teamPicked ? " ✓" : ""}
                            </button>
                          ) : null}
                          {member.branch ? <span className="co-cap"><MapPin size={10} aria-hidden="true" />{member.branch}</span> : null}
                          {member.roles ? <span className="co-cap">{member.roles}</span> : null}
                          {area ? <span className="co-cap co-cap-soft" title={area}>{area}</span> : null}
                          <span className="co-cap co-cap-pending" title={PENDING_HELP}>{member.pendingCalls} pending</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </section>

          {/* ---------------- Right: how to share ---------------- */}
          <section className="co-assign-share" aria-label="How to share">
            <div className="co-share-top">
              {picked.length === 0 ? (
                <p className="co-assign-hint">
                  Pick one or more people on the left. Pick several to share the contacts between them.
                  Filter by branch and use “Pick all shown” to pick a whole group at once.
                </p>
              ) : null}

              {picked.length === 1 ? (
                <div className="co-assign-single">
                  <strong>All {contactCount.toLocaleString("en-IN")} go to {picked[0].name}</strong>
                  <span>They will then have {countLabel(picked[0].pendingCalls + contactCount, "pending call")}.</span>
                </div>
              ) : null}

              {picked.length > 1 ? (
                <>
                  <div className="co-share-row">
                    <span className="co-share-label" id="co-share-label">Share</span>
                    <div className="co-share-modes" role="radiogroup" aria-labelledby="co-share-label">
                      {SHARE_MODES.map((option) => (
                        <button key={option.value} type="button" role="radio" aria-checked={shareMode === option.value}
                          className={shareMode === option.value ? "is-on" : ""} onClick={() => chooseMode(option.value)}>
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="co-share-help">{SHARE_MODES.find((option) => option.value === shareMode)?.help}</p>

                  {shareMode === "equal" ? (
                    <label className="co-check-line">
                      <input type="checkbox" checked={evenOut} onChange={(event) => setEvenOut(event.target.checked)} />
                      Give fewer to people who already have many pending calls
                    </label>
                  ) : null}

                  {shareMode === "batches" ? (
                    <div className="co-share-row co-batch-size">
                      <span className="co-share-label" id="co-batch-label">Each gets</span>
                      <div role="radiogroup" aria-labelledby="co-batch-label">
                        {BATCH_SIZES.map((size) => (
                          <button key={size} type="button" role="radio" aria-checked={batchText === "" && batchSize === size}
                            className={batchText === "" && batchSize === size ? "is-on" : ""} onClick={() => pickBatchSize(size)}>
                            {size}
                          </button>
                        ))}
                        <input type="text" inputMode="numeric" value={batchText} placeholder="Other"
                          className={`co-batch-other${batchText !== "" ? " is-on" : ""}${batchTextInvalid ? " is-invalid" : ""}`}
                          aria-label={`Other batch size, ${MIN_BATCH_SIZE} to ${MAX_BATCH_SIZE}`} aria-invalid={batchTextInvalid}
                          onChange={(event) => typeBatchSize(event.target.value)} />
                      </div>
                      {batchTextInvalid ? <span className="co-field-error">{MIN_BATCH_SIZE} to {MAX_BATCH_SIZE} only.</span> : null}
                    </div>
                  ) : null}

                  {batchesTooBig ? (
                    <p className="co-assign-warning" role="status">
                      Only {countLabel(contactCount, "contact")}: with batches of {batchSize}, not everyone gets one.
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>

            {picked.length > 1 ? (
              <div className="co-share-scroll">
                <table className="co-table co-share-table">
                  <thead>
                    <tr>
                      <th scope="col" className="co-serial">#</th>
                      <th scope="col">Person</th>
                      <th scope="col" className="co-num" title={PENDING_HELP}>Pending now</th>
                      <th scope="col" className="co-num">{shareMode === "batches" ? "Gets now" : "Gets"}</th>
                      <th scope="col">{shareMode === "batches" ? "Next batch" : "Pending after"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {picked.map((member, index) => (
                      <tr key={keyOf(member)}>
                        <td className="co-serial">{index + 1}.</td>
                        <td>
                          <span className="co-name">{member.name}</span>
                          {member.branch ? <span className="co-sub co-inline-sub"> · {member.branch}</span> : null}
                        </td>
                        <td className="co-num">{member.pendingCalls}</td>
                        <td className="co-num">
                          {shareMode === "batches" ? (
                            <strong>{plan.counts[index].toLocaleString("en-IN")}</strong>
                          ) : (
                            <input
                              type="text"
                              inputMode="numeric"
                              className="co-count-input"
                              aria-label={`How many ${member.name} gets`}
                              value={shareMode === "custom" ? (customCounts[keyOf(member)] ?? "0") : String(plan.counts[index])}
                              onChange={(event) => editCount(member, event.target.value)}
                              onFocus={(event) => event.target.select()}
                            />
                          )}
                        </td>
                        <td className="co-sub">
                          {shareMode === "batches"
                            ? (plan.waiting ? `after these ${plan.counts[index]}` : "none left")
                            : member.pendingCalls + plan.counts[index]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {shareMode === "batches" && plan.waiting ? (
                    <tfoot>
                      <tr className="co-waiting-row">
                        <td>Waiting for the team</td>
                        <td />
                        <td className="co-num"><strong>{plan.waiting.toLocaleString("en-IN")}</strong></td>
                        <td className="co-sub">{batchSize} at a time, at random</td>
                      </tr>
                    </tfoot>
                  ) : null}
                  {shareMode === "custom" ? (
                    <tfoot>
                      <tr className={`co-waiting-row${customProblem ? " is-problem" : ""}`}>
                        <td><strong>Total</strong></td>
                        <td />
                        <td className="co-num"><strong>{plan.given.toLocaleString("en-IN")}</strong> of {contactCount.toLocaleString("en-IN")}</td>
                        <td>
                          {customProblem === "too-many"
                            ? `${plan.over.toLocaleString("en-IN")} too many`
                            : customProblem === "none"
                              ? "Give someone at least one"
                              : plan.notAssigned
                                ? `${plan.notAssigned.toLocaleString("en-IN")} stay unassigned`
                                : "All assigned"}
                        </td>
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            ) : <div className="co-share-scroll co-share-empty" />}

            {picked.length ? (
              <div className="co-share-bottom">
                {shareMode === "equal" && picked.length > 1 ? (
                  <p className="co-assign-tip">Tip: type in the Gets column to set your own numbers.</p>
                ) : null}
                <div className="co-assign-extra">
                  <label className="co-field co-field-batchname">
                    <span>Batch name</span>
                    <input type="text" value={batchName} maxLength={100}
                      placeholder="e.g. Kerala winter offer, Pune"
                      onChange={(event) => setBatchName(event.target.value)} />
                  </label>
                  <div className="co-field-tries">
                    <LimitField label="Could not reach: close after"
                      hint="Each 'Could not reach' call counts here. At this many the contact closes as Not reachable."
                      options={TRIES_OPTIONS} choice={triesChoice} onChoice={setTriesChoice}
                      other={otherTries} onOther={setOtherTries} invalid={triesInvalid} />
                    <LimitField label="Call attempts: close after"
                      hint="Interested, Call back later and Not interested count here. At this many, a 'Call back later' closes the contact (attempts used up)."
                      options={ATTEMPTS_OPTIONS} choice={attemptsChoice} onChoice={setAttemptsChoice}
                      other={otherAttempts} onOther={setOtherAttempts} invalid={attemptsInvalid} />
                  </div>
                  <label className="co-field co-field-date">
                    <span>Call by (optional)</span>
                    <input type="date" value={callBy} min={todayIso()} onChange={(event) => setCallBy(event.target.value)} />
                  </label>
                  <label className="co-field co-field-note">
                    <span>
                      Note for the caller (optional)
                      <span className="co-note-count">{note.length}/{MAX_NOTE_LENGTH}</span>
                    </span>
                    <textarea value={note} maxLength={MAX_NOTE_LENGTH} rows={3}
                      placeholder="e.g. Summer 2027 early-bird offers: mention the Europe group tour and the 10% discount till 31 Jan"
                      onChange={(event) => setNote(event.target.value)} />
                  </label>
                </div>
                {saveError ? <div className="co-error co-error-inline" role="alert">{saveError}</div> : null}
              </div>
            ) : null}
          </section>
        </div>

        <div className="co-dialog-foot">
          <button type="button" className="co-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="co-button-primary" onClick={submit} disabled={!canAssign}>
            {saving ? "Assigning…" : assignLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
