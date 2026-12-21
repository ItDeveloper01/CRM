import { batchEndedLines, planGive, previewShare,
  addDays,
  batchStatus,
  callbackChoices,
  conversion,
  isPast,
  leadFormState,
  logCallProblem,
  triesNote,
  attemptsText,
  callByText,
  reportRanges,
  shortDay,
  shortDayTime,
  tabOf,
  toBars,
  toLogCallBody,
  triesLeftText,
  triesText,
} from "./callOutreachWork";

const TODAY = "2026-12-17";

describe("tabOf", () => {
  it("puts open contacts in To call or Call back, closed ones in Done", () => {
    expect(tabOf({ state: "todo" })).toBe("todo");
    expect(tabOf({ state: "callback" })).toBe("callback");
    expect(tabOf({ state: "lead" })).toBe("done");
    expect(tabOf({ state: "no" })).toBe("done");
    expect(tabOf({ state: "nr" })).toBe("done");
    expect(tabOf({ state: "attempts" })).toBe("done");
  });
});

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("offers tomorrow, 3 days and a week", () => {
    expect(callbackChoices(TODAY).map((c) => c.value)).toEqual(["2026-12-18", "2026-12-20", "2026-12-24"]);
  });

  it("writes short days", () => {
    expect(shortDay("2026-12-17T10:00:00", TODAY)).toBe("Today");
    expect(shortDay("2026-12-18", TODAY)).toBe("Tomorrow");
    expect(shortDay("2026-12-16", TODAY)).toBe("Yesterday");
    expect(shortDay("2026-12-05", TODAY)).toBe("5 Dec");
    expect(shortDay("2027-01-05", TODAY)).toBe("5 Jan 2027");
    expect(shortDay(null, TODAY)).toBe("");
    expect(shortDayTime("2026-12-17T11:40:12", TODAY)).toBe("Today, 11:40");
  });

  it("knows past dates", () => {
    expect(isPast("2026-12-16T00:00:00", TODAY)).toBe(true);
    expect(isPast("2026-12-17", TODAY)).toBe(false);
    expect(isPast(null, TODAY)).toBe(false);
  });

  it("gives report ranges ending today", () => {
    const month = reportRanges(TODAY).find((r) => r.value === "month");
    expect(month).toMatchObject({ from: "2026-12-01", to: TODAY });
    const last = reportRanges(TODAY).find((r) => r.value === "lastMonth");
    expect(last).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
  });
});

describe("tries", () => {
  it("shows tries with and without a limit", () => {
    expect(triesText(0, 3)).toBe("Not yet");
    expect(triesText(1, 3)).toBe("1 of 3");
    expect(triesText(2, null)).toBe("2 (no limit)");
    expect(triesLeftText(0, 3)).toBe("3 of 3 left");
    expect(triesLeftText(2, 3)).toBe("1 of 3 left");
    expect(triesLeftText(4, 3)).toBe("0 of 3 left");
    expect(triesLeftText(2, null)).toBe("2 so far · no limit");
    expect(triesLeftText(0, 0)).toBe("0 so far · no limit");
  });

  it("warns on the last try", () => {
    expect(triesNote("NotReached", 2, 3)).toMatch(/could not reach 3 of 3: the contact closes/);
    expect(triesNote("NotReached", 0, 3)).toMatch(/Could not reach 1 of 3: it stays/);
    expect(triesNote("NotReached", 4, null)).toMatch(/No limit/);
    expect(triesNote("Callback", 2, 3, 1)).toBe("Counts as call attempt 2.");
    expect(triesNote("NotInterested", 0, 3, 0, 5)).toBe("Call attempt 1 of 5.");
    expect(triesNote("Callback", 0, 3, 4, 5)).toMatch(/call attempt 5 of 5: the contact closes/);
  });

  it("shows attempts and the could-not-reach count", () => {
    expect(attemptsText({ attempts: 2, maxAttempts: 5, tries: 1, maxTries: 3 })).toEqual({ main: "Calls 2 of 5", sub: "Not reached 1 of 3", warnMain: false, warn: false });
    expect(attemptsText({ attempts: 4, maxAttempts: 5, tries: 2, maxTries: 3 })).toMatchObject({ warnMain: true, warn: true });
    expect(attemptsText({ tries: 0, maxTries: null })).toMatchObject({ main: "Calls 0 · no limit", sub: "Not reached 0 · no limit" });
  });

  it("writes call-by dates", () => {
    expect(callByText(null, null, "2026-12-18")).toBe("Not set");
    expect(callByText("2026-12-21", "2026-12-21", "2026-12-18")).toBe(callByText("2026-12-21", null, "2026-12-18"));
    expect(callByText("2026-12-21", "2026-12-28", "2026-12-18")).toMatch(/ – /);
  });
});

describe("log call form", () => {
  it("asks for what is missing", () => {
    expect(logCallProblem({}, 2, TODAY)).toMatch(/how the call went/);
    expect(logCallProblem({ outcome: "Callback" }, 2, TODAY)).toMatch(/when to call back/);
    expect(logCallProblem({ outcome: "Callback", callbackOn: "2026-12-01" }, 2, TODAY)).toMatch(/past/);
    expect(logCallProblem({ outcome: "NotInterested" }, 2, TODAY)).toMatch(/why/);
    expect(logCallProblem({ outcome: "NotInterested", reasonId: "2" }, 2, TODAY)).toMatch(/which company/);
    expect(logCallProblem({ outcome: "NotInterested", reasonId: "2", competitor: { competitorId: null, otherCompetitor: " " } }, 2, TODAY)).toMatch(/which company/);
    expect(logCallProblem({ outcome: "NotInterested", reasonId: "2", competitor: { competitorId: 7, otherCompetitor: "" } }, 2, TODAY)).toBe("");
    expect(logCallProblem({ outcome: "NotInterested", reasonId: "1" }, 2, TODAY)).toBe("");
    expect(logCallProblem({ outcome: "NotReached" }, 2, TODAY)).toBe("");
  });

  it("sends only the fields of the outcome", () => {
    expect(toLogCallBody({ outcome: "NotReached", reply: "  ", callbackOn: "2026-12-20" }, 2)).toEqual({ outcome: "NotReached", reply: undefined });
    expect(toLogCallBody({ outcome: "Callback", reply: "after 6", callbackOn: "2026-12-20" }, 2))
      .toEqual({ outcome: "Callback", reply: "after 6", callbackOn: "2026-12-20" });
    expect(toLogCallBody({ outcome: "NotInterested", reasonId: "2", competitor: { competitorId: 7 } }, 2))
      .toEqual({ outcome: "NotInterested", reply: undefined, reasonId: 2, competitorId: 7 });
    expect(toLogCallBody({ outcome: "NotInterested", reasonId: "2", competitor: { competitorId: null, otherCompetitor: " Xyz Tours " } }, 2))
      .toEqual({ outcome: "NotInterested", reply: undefined, reasonId: 2, otherCompetitor: "Xyz Tours" });
    expect(toLogCallBody({ outcome: "NotInterested", reasonId: "1", competitor: { competitorId: 7 } }, 2))
      .toEqual({ outcome: "NotInterested", reply: undefined, reasonId: 1 });
  });
});

describe("report", () => {
  it("works out conversion", () => {
    expect(conversion(1, 4)).toBe("25%");
    expect(conversion(0, 0)).toBe("–");
  });

  it("sizes bars against the biggest", () => {
    expect(toBars([{ name: "A", count: 4 }, { name: "B", count: 1 }]).map((b) => b.width)).toEqual(["100%", "25%"]);
    expect(toBars(null)).toEqual([]);
  });

  it("describes batch hand-out", () => {
    expect(batchStatus({ stoppedAt: "x", waiting: 3 })).toMatchObject({ label: "Stopped", canStop: false });
    expect(batchStatus({ waiting: 3 })).toMatchObject({ label: "3 not given yet", canStop: true });
    expect(batchStatus({ waiting: 35, total: 50 })).toMatchObject({ label: "35 of 50 not given yet" });
    expect(batchStatus({ waiting: 4, total: 4 })).toMatchObject({ label: "4 of 4 not given yet" });
    expect(batchStatus({ waiting: 0, total: 5, toCall: 0 })).toMatchObject({ label: "Finished" });
    expect(batchStatus({ waiting: 0, total: 5, toCall: 2 })).toMatchObject({ label: "All given" });
    expect(batchStatus({ waiting: 0, total: 0, toCall: 0 })).toMatchObject({ label: "All taken back", canStop: false });
  });
});

describe("leadFormState", () => {
  it("carries the mobile number, source and where to come back", () => {
    expect(leadFormState({ assignmentId: 5, leadId: 9, mobileNo: " 9822012345 ", mobileCountryCode: "", name: "Mr. A" }, 16)).toEqual({
      callOutreach: {
        assignmentId: 5,
        leadId: 9,
        mobileNo: "9822012345",
        mobileCountryCode: "+91",
        name: "Mr. A",
        enquirySourceId: 16,
        returnTo: "/CallOutreach/MyCalls",
      },
    });
  });
});

describe("previewShare (Add staff)", () => {
  const row = (assignedTo, state = "todo", called = false) => ({ assignedTo, assignedToName: assignedTo.toUpperCase(), state, lastCallAt: called ? "2026-12-19" : null, history: [] });
  const contacts = [row("a"), row("a"), row("a"), row("a", "todo", true), row("b"), row("b"), row("c", "callback")];
  const members = new Set(["a", "b", "c"]);

  test("waiting: the new person gets the count, not given yet goes down", () => {
    const { rows, waitingAfter } = previewShare({ contacts, memberIds: members, newUserId: "d", mode: "waiting", count: 3, waiting: 10 });
    expect(rows[0]).toMatchObject({ key: "d", isNew: true, now: 0, change: 3 });
    expect(waitingAfter).toBe(7);
  });

  test("rebalance: takes never-called ones round by round from whoever has the most", () => {
    const { rows } = previewShare({ contacts, memberIds: members, newUserId: "d", mode: "rebalance", count: 3, waiting: 0 });
    const by = Object.fromEntries(rows.map((r) => [r.key, r.change]));
    expect(by).toEqual({ d: 3, a: -2, b: -1, c: 0 });
  });

  test("nobody picked: no change", () => {
    const { rows } = previewShare({ contacts, memberIds: members, newUserId: "", mode: "rebalance", count: 3, waiting: 0 });
    expect(rows.every((r) => r.change === 0)).toBe(true);
  });
});

describe("planGive (Give to table)", () => {
  const c = (assignmentId, assignedTo, state = "todo") => ({ assignmentId, assignedTo, state });
  const ticked = [c(1, "a"), c(2, "a"), c(3, "b"), c(4, "b", "no"), c(5, "c")];
  const people = [{ userId: "a", name: "A", openNow: 5 }, { userId: "b", name: "B", openNow: 2 }, { userId: "d", name: "D", openNow: 0 }];

  test("one person gets all five; the others' open ones go out", () => {
    const plan = planGive({ ticked, people, mode: "one", chosen: "d" });
    expect(plan.problem).toBe("");
    expect(plan.rows.map((r) => [r.userId, r.share, r.change, r.after])).toEqual([["a", 0, -2, 3], ["b", 0, -1, 1], ["d", 5, 5, 5]]);
    expect(plan.splits).toEqual([{ userId: "d", assignmentIds: [1, 2, 3, 4, 5] }]);
  });

  test("equal split keeps what people already hold, extra goes to the fewest open", () => {
    const plan = planGive({ ticked, people, mode: "equal", chosen: ["a", "b"] });
    const a = plan.splits.find((s) => s.userId === "a").assignmentIds;
    const b = plan.splits.find((s) => s.userId === "b").assignmentIds;
    expect(b).toHaveLength(3); // B has fewer open, so gets the extra one
    expect(a).toEqual([1, 2]); // A keeps their own two
    expect(b.slice(0, 1)).toEqual([3]); // B keeps their open one first
  });

  test("custom numbers must add up to the ticked count", () => {
    expect(planGive({ ticked, people, mode: "custom", custom: { a: 1, d: 2 } }).problem).toMatch(/2 still to give/);
    expect(planGive({ ticked, people, mode: "custom", custom: { a: 4, d: 2 } }).problem).toMatch(/1 too many/);
    const ok = planGive({ ticked, people, mode: "custom", custom: { a: 2, d: 3 } });
    expect(ok.problem).toBe("");
    expect(ok.rows.find((r) => r.userId === "d")).toMatchObject({ share: 3, after: 3 });
  });
});

describe("batchEndedLines", () => {
  const today = "2026-12-21";
  test("stopped and taken back", () => {
    expect(batchEndedLines({ stoppedAt: "2026-12-21T10:00:00", stoppedByName: "Gayatri Patil", takenBack: 34,
      takenBackByName: "Sanjay Rao", takenBackAt: "2026-12-21T11:00:00", total: 16 }, today))
      .toEqual(["Stopped by Gayatri Patil · Today", "34 taken back by Sanjay Rao · Today"]);
  });
  test("every contact called", () => {
    expect(batchEndedLines({ total: 5, toCall: 0, waiting: 0, takenBack: 0 }, today)).toEqual(["Every contact called"]);
  });
});
