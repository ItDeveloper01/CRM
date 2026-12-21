import {
  activeFilterCount,
  buildTeamTree,
  descendantsOf,
  matchesTeamFilter,
  countLabel,
  DEFAULT_FILTERS,
  describeAssignResult,
  isAssignable,
  planShare,
  toAssignFilter,
  SEGMENT_DEFAULT_SORT,
  formatAmount,
  formatDate,
  formatPhone,
  fullName,
  statusTone,
  toApiQuery,
} from "./callOutreachHelpers";
import { buildCallOutreachQuery } from "../api/callOutreachApi";

describe("Call Outreach helpers", () => {
  test("fullName skips empty parts", () => {
    expect(fullName({ title: "Mr", firstName: "Rahul", middleName: " ", lastName: "Deshmukh" })).toBe("Mr Rahul Deshmukh");
    expect(fullName(null)).toBe("");
  });

  test("formatPhone groups 10-digit numbers and defaults to +91", () => {
    expect(formatPhone("+91", "9822012345")).toBe("+91 98220 12345");
    expect(formatPhone("", "9822012345")).toBe("+91 98220 12345");
    expect(formatPhone("+1", "4155550100")).toBe("+1 41555 50100");
    expect(formatPhone("+91", "98220")).toBe("+91 98220");
    expect(formatPhone("+91", "")).toBe("");
  });

  test("formatDate reads ISO dates without time-zone shifts", () => {
    expect(formatDate("2025-02-05")).toBe("05 Feb 2025");
    expect(formatDate("2025-12-31T23:30:00")).toBe("31 Dec 2025");
    expect(formatDate(null)).toBe("");
    expect(formatDate("not a date")).toBe("");
  });

  test("formatAmount uses Indian grouping and hides zero", () => {
    expect(formatAmount(125000)).toBe("₹1,25,000");
    expect(formatAmount(0)).toBe("");
    expect(formatAmount(null)).toBe("");
  });

  test("statusTone maps CRM status names", () => {
    expect(statusTone("Confirmed")).toBe("confirmed");
    expect(statusTone("LOST")).toBe("lost");
    expect(statusTone("Postponed")).toBe("postponed");
    expect(statusTone("Open")).toBe("open");
    expect(statusTone(undefined)).toBe("neutral");
  });

  test("countLabel uses singular for one", () => {
    expect(countLabel(1, "trip")).toBe("1 trip");
    expect(countLabel(0, "trip")).toBe("0 trips");
    expect(countLabel(3, "trip")).toBe("3 trips");
    expect(countLabel(undefined, "trip")).toBe("0 trips");
    expect(countLabel(1425, "contact")).toBe("1,425 contacts");
  });

  test("every quick filter has a default sort that the API accepts", () => {
    const allowed = ["lastTrip", "name", "trips", "lastEnquiry", "lastLost"];
    ["travelled", "lost", "open", "never", "all"].forEach((segment) => {
      expect(allowed).toContain(SEGMENT_DEFAULT_SORT[segment]);
    });
  });

  test("activeFilterCount ignores segment and sort", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, city: "Pune", minTrips: "2", segment: "lost", sort: "name" })).toBe(2);
  });

  test("activeFilterCount counts the Assigned filter only when changed", () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, assigned: "all" })).toBe(1);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, assigned: "unassigned" })).toBe(0);
  });

  // Same cases as the API returned in testing (CallOutreachSharePlanner.cs)
  test("planShare equal: as even as possible, extras to the first people", () => {
    const people = [{ pendingCalls: 0 }, { pendingCalls: 0 }, { pendingCalls: 0 }];
    expect(planShare({ total: 14, people, mode: "equal" })).toEqual({ counts: [5, 5, 4], waiting: 0 });
    expect(planShare({ total: 2, people, mode: "equal" })).toEqual({ counts: [1, 1, 0], waiting: 0 });
  });

  test("planShare even-out gives fewer to people with more calls", () => {
    const people = [{ pendingCalls: 3 }, { pendingCalls: 0 }];
    expect(planShare({ total: 6, people, mode: "equal", evenOut: true })).toEqual({ counts: [2, 4], waiting: 0 });
  });

  test("planShare batches: a batch each now, the rest waits", () => {
    const people = [{}, {}, {}];
    expect(planShare({ total: 11, people, mode: "batches", batchSize: 3 })).toEqual({ counts: [3, 3, 3], waiting: 2 });
    expect(planShare({ total: 4, people, mode: "batches", batchSize: 3 })).toEqual({ counts: [3, 1, 0], waiting: 0 });
  });

  test("planShare with one person gives them everything", () => {
    expect(planShare({ total: 9, people: [{ pendingCalls: 4 }], mode: "batches", batchSize: 2 })).toEqual({ counts: [9], waiting: 0 });
  });

  test("toAssignFilter drops empty values and sends numbers", () => {
    expect(toAssignFilter({ ...DEFAULT_FILTERS, homeBranchId: "2", minTrips: "", city: " Pune " })).toEqual({
      segment: "all", assigned: "unassigned", lastResult: "any", sort: "lastEnquiry", homeBranchId: 2, city: "Pune",
    });
  });

  test("describeAssignResult names who got how many", () => {
    expect(describeAssignResult({
      assigned: 9, waiting: 2, skipped: 1,
      people: [{ name: "Jay Shah", given: 3 }, { name: "Manali Dhamale", given: 3 }, { name: "Nachiket Joglekar", given: 3 }],
    })).toBe("9 contacts assigned: Jay 3, Manali 3 and Nachiket 3. 2 more will follow in batches as they finish. 1 left out: already with someone.");
  });

  test("isAssignable is false for assigned or waiting people", () => {
    expect(isAssignable({ assignmentStatus: null })).toBe(true);
    expect(isAssignable({ assignmentStatus: "Assigned" })).toBe(false);
    expect(isAssignable({ assignmentStatus: "Waiting" })).toBe(false);
  });

  test("query string leaves out empty filters and adds paging", () => {
    const query = buildCallOutreachQuery(toApiQuery({ ...DEFAULT_FILTERS, city: " Pune ", search: "" }, 3));
    const params = new URLSearchParams(query);
    expect(params.get("segment")).toBe("all");
    expect(params.get("city")).toBe("Pune");
    expect(params.get("page")).toBe("3");
    expect(params.get("pageSize")).toBe("50");
    expect(params.has("search")).toBe(false);
    expect(params.has("minTrips")).toBe(false);
  });
});

describe("assign window (team and custom numbers)", () => {
  const team = [
    { userId: "lead", name: "Lata Lead", managerUserId: "boss", branch: "Pune Ho", roles: "Manager", categories: "Holiday", pendingCalls: 12, leadsMade: 3 },
    { userId: "amit", name: "Amit A", managerUserId: "lead", branch: "Pune Ho", roles: "User", categories: "Visa", pendingCalls: 0, leadsMade: 0 },
    { userId: "bina", name: "Bina B", managerUserId: "lead", branch: "Nashik", roles: "User", categories: "Holiday", pendingCalls: 7, leadsMade: 1 },
    { userId: "chetan", name: "Chetan C", managerUserId: "boss", branch: "Nashik", roles: "User", categories: "Holiday", pendingCalls: 5, leadsMade: 0 },
  ];

  test("planShare custom: typed numbers, the rest not assigned, too many flagged", () => {
    const people = [{}, {}, {}];
    expect(planShare({ total: 10, people, mode: "custom", customCounts: [4, "2", ""] }))
      .toEqual({ counts: [4, 2, 0], waiting: 0, given: 6, notAssigned: 4, over: 0 });
    expect(planShare({ total: 5, people, mode: "custom", customCounts: [4, 3, -2] }))
      .toEqual({ counts: [4, 3, 0], waiting: 0, given: 7, notAssigned: 0, over: 2 });
  });

  test("describeAssignResult mentions contacts not assigned", () => {
    expect(describeAssignResult({ assigned: 3, waiting: 0, skipped: 0, notAssigned: 2, people: [{ name: "Amit A", given: 3 }] }))
      .toBe("3 contacts assigned: Amit 3. 2 not assigned: they stay in the list.");
  });

  test("matchesTeamFilter: branch, reports to, calls to make, leads made, search", () => {
    const names = (filters) => team.filter((m) => matchesTeamFilter(m, filters)).map((m) => m.userId);
    expect(names({ branch: "Nashik" })).toEqual(["bina", "chetan"]);
    expect(names({ reportsTo: "lead" })).toEqual(["amit", "bina"]);
    expect(names({ load: "lt5" })).toEqual(["amit"]);
    expect(names({ load: "5to10" })).toEqual(["bina", "chetan"]);
    expect(names({ load: "gt10" })).toEqual(["lead"]);
    expect(names({ leads: "none" })).toEqual(["amit", "chetan"]);
    expect(names({ leads: "some" })).toEqual(["lead", "bina"]);
    expect(names({ search: "visa" })).toEqual(["amit"]);
  });

  test("buildTeamTree: parents, levels and everyone below", () => {
    const { parentOf, childrenOf, levelOf } = buildTeamTree(team);
    expect(parentOf.get("amit")).toBe("lead");
    expect(parentOf.get("lead")).toBeNull();
    expect(levelOf.get("bina")).toBe(1);
    expect(levelOf.get("chetan")).toBe(0);
    expect(descendantsOf("lead", childrenOf)).toEqual(["amit", "bina"]);
  });
});
