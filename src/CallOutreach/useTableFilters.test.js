import { columnChoices, filterAndSortRows } from "./useTableFilters";

const columns = {
  name: { value: (r) => r.name, type: "text" },
  branch: { value: (r) => r.branch, type: "select" },
  leads: { value: (r) => r.leads, type: "number" },
};
const rows = [
  { name: "Dhruv Rathi", branch: "Pune Ho", leads: 1 },
  { name: "Bhishma Prabhu", branch: "Pune Ho", leads: 0 },
  { name: "AirManager MSD", branch: "Nashik", leads: 3 },
  { name: "No Branch", branch: null, leads: 2 },
];

test("text filter matches part of the name, any case", () => {
  expect(filterAndSortRows(rows, columns, { name: "rat" }).map((r) => r.name)).toEqual(["Dhruv Rathi"]);
});

test("option filter keeps any ticked value", () => {
  expect(filterAndSortRows(rows, columns, { branch: ["nashik", "Pune Ho"] })).toHaveLength(3);
  expect(filterAndSortRows(rows, columns, { branch: [] })).toHaveLength(4);
});

test("sorts numbers and text, blanks last, and reverses", () => {
  expect(filterAndSortRows(rows, columns, {}, { key: "leads", direction: "desc" }).map((r) => r.leads)).toEqual([3, 2, 1, 0]);
  expect(filterAndSortRows(rows, columns, {}, { key: "branch", direction: "asc" }).map((r) => r.branch)).toEqual(["Nashik", "Pune Ho", "Pune Ho", null]);
});

test("choices are distinct and sorted", () => {
  expect(columnChoices(rows, columns.branch)).toEqual(["Nashik", "Pune Ho"]);
});
