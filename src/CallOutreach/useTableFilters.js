// Release V8 · Call Outreach (2026-12-17): header filters and sorting for the Call Outreach
// tables, in the same way as the dashboard buckets (SortFilterHeader / FilterPopover from
// BucketCard): text columns get a "contains" search, option columns a tick list, and a
// click on the header text sorts (again to reverse).
import { useMemo, useState } from "react";

/**
 * columns: { [key]: { value: (row) => any, type?: "text" | "select" | "number" } }
 * filters: { [key]: string | string[] }   sort: { key, direction: "asc" | "desc" }
 */
export function filterAndSortRows(rows, columns, filters = {}, sort = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const active = Object.entries(filters).filter(([key, wanted]) =>
    columns[key] && (Array.isArray(wanted) ? wanted.length > 0 : String(wanted ?? "").trim() !== ""));

  const kept = list.filter((row) => active.every(([key, wanted]) => {
    const raw = columns[key].value(row);
    const text = String(raw ?? "").toLowerCase();
    if (Array.isArray(wanted)) return wanted.some((item) => String(item).toLowerCase() === text);
    return text.includes(String(wanted).trim().toLowerCase());
  }));

  const column = sort.key ? columns[sort.key] : null;
  if (!column) return kept;
  const factor = sort.direction === "desc" ? -1 : 1;
  return [...kept].sort((a, b) => {
    const x = column.value(a);
    const y = column.value(b);
    if (x === y) return 0;
    if (x === null || x === undefined || x === "") return 1; // blanks last
    if (y === null || y === undefined || y === "") return -1;
    if (typeof x === "number" && typeof y === "number") return (x - y) * factor;
    return String(x).localeCompare(String(y), "en", { numeric: true, sensitivity: "base" }) * factor;
  });
}

/** Distinct, sorted values of a column: the choices for an option-list filter. */
export function columnChoices(rows, column) {
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const value = column.value(row);
    if (value !== null && value !== undefined && String(value).trim() !== "") seen.add(String(value));
  });
  return [...seen].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

/** State + props for SortFilterHeader, per column. */
export default function useTableFilters(rows, columns) {
  const [filters, setFilters] = useState({});
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });

  const shown = useMemo(() => filterAndSortRows(rows, columns, filters, sortConfig), [rows, columns, filters, sortConfig]);
  const activeCount = Object.values(filters).filter((v) => (Array.isArray(v) ? v.length : String(v ?? "").trim())).length;

  const setFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const clearFilter = (key) => setFilters((current) => {
    const next = { ...current };
    delete next[key];
    return next;
  });
  const clearAll = () => setFilters({});
  const onSort = (key) => setSortConfig((current) => ({
    key,
    direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
  }));

  /** Props for SortFilterHeader: header(key, "Label", { filter: false }). */
  const header = (key, text, options = {}) => {
    const column = columns[key] || {};
    const type = column.type === "select" ? "select" : "text";
    return {
      text,
      sortKey: key,
      filterKey: key,
      sortConfig,
      onSort,
      filterValue: filters[key] ?? (type === "select" ? [] : ""),
      onFilterChange: (value) => setFilter(key, value),
      onFilterClear: () => clearFilter(key),
      filterType: type,
      filterOptions: type === "select" ? columnChoices(rows, column) : [],
      showFilter: options.filter !== false && column.type !== "number",
      wrap: options.wrap,
      center: options.center,
    };
  };

  return { shown, filters, setFilter, clearFilter, clearAll, activeCount, sortConfig, header };
}
