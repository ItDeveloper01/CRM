import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, Search, X } from "lucide-react";
import {
  compareUsersByStatus,
  getUserStatus,
  USER_STATUSES,
  getUserStatusList,
  RECIPIENT_LABELS,
  RECIPIENT_TYPES,
  USER_STATUS_STYLES,
} from "./emailHtmlUtils";

// =====================================================================
// "Select users" dialog: every CRM user in a list with their status, gender,
// work email, designation, role, department, vertical and branch, sorted
// Active first; click a column heading to sort by it (again to reverse).
// Filter by status (Active by default) / gender / department / vertical /
// role / branch or search, tick users (or tick all the filtered ones) and
// add them to To, CC or BCC in one go.
// =====================================================================

const filterSelectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: 36,
    borderRadius: 8,
    fontSize: 13,
    borderColor: state.isFocused ? "#3b82f6" : "#e5e7eb",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(59,130,246,0.15)" : "none",
  }),
  menu: (base) => ({ ...base, fontSize: 13 }),
  menuPortal: (base) => ({ ...base, zIndex: 1600 }),
};

const unique = (values) => [...new Set(values.filter(Boolean))];

const FILTERS = [
  { key: "department", label: "Department", lookup: "departments" },
  { key: "vertical", label: "Vertical", lookup: "verticals" },
  { key: "role", label: "Role", lookup: "roles" },
  { key: "branch", label: "Branch", lookup: "branches" },
];

const NOT_SET = "__notset";

// Sortable columns: key -> row field. Empty values always go last.
const COLUMNS = [
  { key: "name", label: "Name" },
  { key: "status", label: "Status" },
  { key: "gender", label: "Gender" },
  { key: "email", label: "Work email" },
  { key: "designation", label: "Designation" },
  { key: "roles", label: "Role" },
  { key: "departments", label: "Department" },
  { key: "verticals", label: "Vertical" },
  { key: "branch", label: "Branch" },
];

const statusRank = (status) => {
  const i = USER_STATUSES.indexOf(status);
  return i === -1 ? USER_STATUSES.length : i;
};

const SECTION_BADGE = {
  TO: "bg-blue-50 text-blue-700",
  CC: "bg-emerald-50 text-emerald-700",
  BCC: "bg-purple-50 text-purple-700",
};

const EmailUserPickerDialog = ({ open, onClose, users, lookups, assignmentByUser, initialTarget = "TO", onAdd }) => {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({});
  const [status, setStatus] = useState("Active");
  const [sort, setSort] = useState({ key: "status", dir: "asc" });
  const [checked, setChecked] = useState(() => new Set());
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (open) {
      setChecked(new Set());
      setNotice("");
    }
  }, [open]);

  const rows = useMemo(
    () =>
      [...(users || [])].sort(compareUsersByStatus).map((user) => {
        const assignments = user.assignments || [];
        const row = {
          user,
          name: user.fullName || user.emailId,
          roles: unique(assignments.map((a) => a.roleName)).join(", "),
          departments: unique(assignments.map((a) => a.departmentName)).join(", "),
          verticals: unique(assignments.map((a) => a.verticalName)).join(", "),
          branch: user.branchName || "",
          designation: user.designation || "",
          status: getUserStatus(user),
          gender: String(user.gender || "").trim(),
          email: user.emailId || "",
        };
        row.searchText = [row.name, user.emailId, row.designation, row.roles, row.departments, row.verticals, row.branch, row.gender]
          .join(" ")
          .toLowerCase();
        return row;
      }),
    [users]
  );

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase();
    return rows.filter(({ user, searchText, status: rowStatus }) => {
      if (status && rowStatus !== status) return false;
      if (text && !searchText.includes(text)) return false;
      const assignments = user.assignments || [];
      if (filters.department && !assignments.some((a) => a.departmentId === filters.department)) return false;
      if (filters.vertical && !assignments.some((a) => a.verticalId === filters.vertical)) return false;
      if (filters.role && !assignments.some((a) => a.roleId === filters.role)) return false;
      if (filters.branch && user.branchId !== filters.branch) return false;
      if (filters.gender && (user.gender ? String(user.gender).trim() : NOT_SET) !== filters.gender) return false;
      return true;
    });
  }, [rows, search, filters, status]);

  const sorted = useMemo(() => {
    const dir = sort.dir === "desc" ? -1 : 1;
    const compare = (a, b) => {
      if (sort.key === "status") return (statusRank(a.status) - statusRank(b.status)) * dir;
      const x = String(a[sort.key] || "");
      const y = String(b[sort.key] || "");
      if (!x !== !y) return x ? -1 : 1; // empty values last
      return x.localeCompare(y, undefined, { sensitivity: "base" }) * dir;
    };
    return [...filtered].sort((a, b) => compare(a, b) || compareUsersByStatus(a.user, b.user));
  }, [filtered, sort]);

  const changeSort = (key) =>
    setSort((current) => (current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const genderOptions = useMemo(() => {
    const values = unique(rows.map((r) => r.gender)).sort();
    const options = values.map((value) => ({ value, label: `${value} (${rows.filter((r) => r.gender === value).length})` }));
    const notSet = rows.filter((r) => !r.gender).length;
    if (notSet) options.push({ value: NOT_SET, label: `Not set (${notSet})` });
    return options;
  }, [rows]);

  const statusOptions = useMemo(
    () =>
      getUserStatusList(users).map((value) => ({
        value,
        label: `${value} (${rows.filter((r) => r.status === value).length})`,
      })),
    [users, rows]
  );

  const filteredIds = filtered.map((r) => r.user.userId);
  const checkedInView = filteredIds.filter((id) => checked.has(id)).length;
  const allChecked = filteredIds.length > 0 && checkedInView === filteredIds.length;

  const toggle = (id) =>
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setChecked((current) => {
      const next = new Set(current);
      filteredIds.forEach((id) => (allChecked ? next.delete(id) : next.add(id)));
      return next;
    });

  const hasFilters = Boolean(search.trim()) || Object.values(filters).some(Boolean) || status !== "Active";

  // The dialog stays open so more users can be added; "Done" closes it.
  const add = (type) => {
    const count = checked.size;
    onAdd(type, Array.from(checked));
    setChecked(new Set());
    setNotice(`${count} user${count === 1 ? "" : "s"} added to ${RECIPIENT_LABELS[type]}. Select more users, or click Done.`);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xl">
      <DialogTitle className="!pb-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-base font-semibold text-gray-900">Select users</div>
            <div className="text-xs font-normal text-gray-500">
              CRM users with their work email (Active users shown by default). Tick users, then add them to To, CC or BCC.
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>
      </DialogTitle>

      <DialogContent className="!pb-2">
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8">
          <div className="relative lg:col-span-2">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, designation..."
              className="h-9 w-full rounded-lg border border-gray-200 pl-8 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <Select
            options={statusOptions}
            value={statusOptions.find((o) => o.value === status) || null}
            onChange={(o) => setStatus(o?.value ?? "")}
            isClearable
            placeholder="All statuses"
            aria-label="Filter by status"
            styles={filterSelectStyles}
            menuPortalTarget={document.body}
          />
          <Select
            options={genderOptions}
            value={genderOptions.find((o) => o.value === filters.gender) || null}
            onChange={(o) => setFilters((f) => ({ ...f, gender: o?.value ?? null }))}
            isClearable
            placeholder="All genders"
            aria-label="Filter by gender"
            styles={filterSelectStyles}
            menuPortalTarget={document.body}
          />
          {FILTERS.map(({ key, label, lookup }) => {
            const options = (lookups?.[lookup] || []).map((item) => ({ value: item.id, label: item.name }));
            return (
              <Select
                key={key}
                options={options}
                value={options.find((o) => o.value === filters[key]) || null}
                onChange={(o) => setFilters((f) => ({ ...f, [key]: o?.value ?? null }))}
                isClearable
                placeholder={`All ${label.toLowerCase()}s`}
                aria-label={`Filter by ${label}`}
                styles={filterSelectStyles}
                menuPortalTarget={document.body}
              />
            );
          })}
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span>
            Showing {filtered.length} of {rows.length} users · <b className="text-gray-800">{checked.size} selected</b>
          </span>
          <div className="flex items-center gap-3">
            {checked.size > 0 && (
              <button type="button" onClick={() => setChecked(new Set())} className="text-blue-600 hover:underline">
                Clear selection
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setFilters({});
                  setStatus("Active");
                }}
                className="text-blue-600 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Fixed height, so the dialog keeps its size however many users match. */}
        <div className="h-[55vh] min-h-[280px] overflow-auto rounded-lg border border-gray-200">
          <table className="min-w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    ref={(el) => {
                      if (el) el.indeterminate = checkedInView > 0 && !allChecked;
                    }}
                    onChange={toggleAll}
                    disabled={filteredIds.length === 0}
                    aria-label="Select all shown users"
                    className="h-4 w-4 cursor-pointer accent-blue-600"
                  />
                </th>
                {COLUMNS.map(({ key, label }) => {
                  const active = sort.key === key;
                  const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th
                      key={key}
                      className="px-3 py-2"
                      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <button
                        type="button"
                        onClick={() => changeSort(key)}
                        title={`Sort by ${label}`}
                        className={`inline-flex items-center gap-1 whitespace-nowrap uppercase tracking-wide hover:text-gray-800 ${
                          active ? "text-blue-700" : ""
                        }`}
                      >
                        {label}
                        <Icon size={12} className={active ? "" : "opacity-40"} />
                      </button>
                    </th>
                  );
                })}
                <th className="px-3 py-2">Added to</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.map((row) => {
                const id = row.user.userId;
                const inType = assignmentByUser[id];
                const isChecked = checked.has(id);
                return (
                  <tr
                    key={id}
                    onClick={() => toggle(id)}
                    className={`cursor-pointer ${isChecked ? "bg-blue-50/60" : "hover:bg-gray-50"}`}
                  >
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggle(id)}
                        aria-label={`Select ${row.name}`}
                        className="h-4 w-4 cursor-pointer accent-blue-600"
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900">{row.name}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                          USER_STATUS_STYLES[row.status] || "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{row.gender || "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{row.user.emailId}</td>
                    <td className="px-3 py-2 text-gray-600">{row.designation || "-"}</td>
                    <td className="px-3 py-2 text-gray-600">{row.roles || "-"}</td>
                    <td className="px-3 py-2 text-gray-600">{row.departments || "-"}</td>
                    <td className="px-3 py-2 text-gray-600">{row.verticals || "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{row.branch || "-"}</td>
                    <td className="px-3 py-2">
                      {inType ? (
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SECTION_BADGE[inType]}`}>
                          {RECIPIENT_LABELS[inType]}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-300">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-center text-sm text-gray-500">
                    No users match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>

      <DialogActions className="!px-6 !pb-4">
        {notice ? (
          <span role="status" className="mr-auto inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
            <CheckCircle2 size={14} /> {notice}
          </span>
        ) : (
          <span className="mr-auto text-xs text-gray-500">
            Users already in another section are moved to the section you choose.
          </span>
        )}
        {RECIPIENT_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            disabled={checked.size === 0}
            onClick={() => add(type)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
              type === initialTarget
                ? "bg-blue-600 text-white hover:bg-blue-700"
                : "border border-blue-200 bg-white text-blue-700 hover:bg-blue-50"
            }`}
          >
            Add to {RECIPIENT_LABELS[type]}
          </button>
        ))}
        <button
          type="button"
          onClick={onClose}
          className="ml-2 rounded-lg bg-gray-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-gray-900"
        >
          Done
        </button>
      </DialogActions>
    </Dialog>
  );
};

export default EmailUserPickerDialog;
