// Release V8 · Call Outreach step 3-4 (2026-12-17): shared bits of My calls, the Log call
// window, the Outreach report and its batch / person pages. No React here, so it is easy to test.
import { COMPETITOR_REQUIRED_MESSAGE, isCompetitorChosen } from "../Competitors/competitorApi";

/** Where "Create lead" sends the caller, and where the lead form returns to. */
export const LEAD_FORM_ROUTE = "/LeadsGeneration";
export const MY_CALLS_ROUTE = "/CallOutreach/MyCalls";
export const REPORT_ROUTE = "/CallOutreach/Report";

/** State of a contact, as the API gives it. */
export const STATES = {
  todo: { label: "To call", tone: "neutral" },
  callback: { label: "Call back", tone: "open" },
  lead: { label: "Lead created", tone: "confirmed" },
  no: { label: "Not interested", tone: "neutral" },
  nr: { label: "Not reachable", tone: "lost" },
  attempts: { label: "Attempts used up", tone: "lost" },
  waiting: { label: "Not given yet", tone: "neutral" },
  withdrawn: { label: "Taken back", tone: "neutral" },
};

export const CONTACT_TYPES = {
  travelled: { label: "Travelled with us", tone: "confirmed" },
  lost: { label: "Lost lead", tone: "lost" },
  open: { label: "Open lead", tone: "open" },
  never: { label: "Never had a lead", tone: "postponed" },
};

export const OUTCOMES = [
  { value: "Interested", label: "Interested", help: "Create the lead now" },
  { value: "Callback", label: "Call back later", help: "Pick a date · counts as an attempt" },
  { value: "NotInterested", label: "Not interested", help: "Closes this contact · counts as an attempt" },
  { value: "NotReached", label: "Could not reach", help: "Not an attempt · closes after the limit" },
];

export const MY_CALL_TABS = [
  { value: "todo", label: "To call" },
  { value: "callback", label: "Call back" },
  { value: "done", label: "Done" },
];

const CLOSED_STATES = new Set(["lead", "no", "nr", "attempts"]);

/** Which My calls tab a row belongs to. */
export function tabOf(row) {
  if (CLOSED_STATES.has(row.state)) return "done";
  return row.state === "callback" ? "callback" : "todo";
}

/** Local date as yyyy-mm-dd (not UTC, so late evening stays "today"). */
export function isoDay(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return isoDay(new Date(year, month - 1, day + days));
}

/** Quick call-back choices: tomorrow, in 3 days, next week. */
export function callbackChoices(today = isoDay()) {
  return [
    { label: "Tomorrow", value: addDays(today, 1) },
    { label: "In 3 days", value: addDays(today, 3) },
    { label: "Next week", value: addDays(today, 7) },
  ];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "18 Dec" (this year) or "18 Dec 2027"; "Today" / "Tomorrow" / "Yesterday" when close. */
export function shortDay(value, today = isoDay()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
  if (!match) return "";
  const iso = match[0];
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  if (iso === addDays(today, -1)) return "Yesterday";
  const [, year, month, day] = match;
  const base = `${Number(day)} ${MONTHS[Number(month) - 1]}`;
  return year === today.slice(0, 4) ? base : `${base} ${year}`;
}

/** "18 Dec, 11:40" for a call time. */
export function shortDayTime(value, today = isoDay()) {
  const text = String(value ?? "");
  const day = shortDay(text, today);
  const time = /T(\d{2}):(\d{2})/.exec(text);
  return day && time ? `${day}, ${time[1]}:${time[2]}` : day;
}

/** True when the date is before today. */
export function isPast(value, today = isoDay()) {
  const iso = String(value ?? "").slice(0, 10);
  return iso.length === 10 && iso < today;
}

/** "Not yet", "1 of 3", "2 (no limit)" */
export function triesText(tries, maxTries) {
  if (!tries) return "Not yet";
  return maxTries ? `${tries} of ${maxTries}` : `${tries} (no limit)`;
}

/**
 * Tries ("Call back later" and "Not interested" calls), as the caller sees them.
 * With a limit: how many are left ("1 of 3 left"). No limit: how many so far ("2 so far · no limit").
 */
export function triesLeftText(tries, maxTries) {
  const used = tries || 0;
  if (!maxTries) return `${used} so far · no limit`;
  return `${Math.max(maxTries - used, 0)} of ${maxTries} left`;
}

/**
 * The text under "How did the call go?". Every outcome except "Could not reach" is an attempt (no limit).
 * "Could not reach" has its own count; at the manager's limit the contact closes as Not reachable.
 */
export function triesNote(outcome, tries, maxTries, attempts = 0, maxAttempts = null) {
  if (outcome === "NotReached") {
    const next = (tries || 0) + 1;
    if (!maxTries) return `Could not reach ${next}. No limit: it stays in To call.`;
    return next >= maxTries
      ? `This is could not reach ${next} of ${maxTries}: the contact closes as Not reachable.`
      : `Could not reach ${next} of ${maxTries}: it stays in To call.`;
  }
  if (!outcome) return "";
  const next = (attempts || 0) + 1;
  if (!maxAttempts) return `Counts as call attempt ${next}.`;
  if (outcome === "Callback" && next >= maxAttempts) {
    return `This is call attempt ${next} of ${maxAttempts}: the contact closes (attempts used up), so there is no call back.`;
  }
  return `Call attempt ${next} of ${maxAttempts}.`;
}

/** The two counts, each against its own limit: call attempts (spoken calls) and could not reach. */
export function attemptsText(row) {
  const attempts = row.attempts || 0;
  const notReached = row.tries || 0;
  const near = (used, max) => !!max && used > 0 && used >= max - 1;
  return {
    main: row.maxAttempts ? `Calls ${attempts} of ${row.maxAttempts}` : `Calls ${attempts} · no limit`,
    sub: row.maxTries ? `Not reached ${notReached} of ${row.maxTries}` : `Not reached ${notReached} · no limit`,
    warnMain: near(attempts, row.maxAttempts),
    warn: near(notReached, row.maxTries),
  };
}

/** A call-by date range as one short text: "21 Dec", "21 Dec – 28 Dec" or "Not set". */
export function callByText(from, to, today) {
  if (!from) return "Not set";
  const a = shortDay(from, today);
  const b = to ? shortDay(to, today) : a;
  return a === b ? a : `${a} – ${b}`;
}

/**
 * Checks the Log call form. Returns the message to show, or "" when it can be saved.
 * form: { outcome, callbackOn, reasonId, competitorId, otherCompetitor }.
 */
export function logCallProblem(form, competitorReasonId, today = isoDay()) {
  if (!form.outcome) return "Pick how the call went.";
  if (form.outcome === "Callback") {
    if (!form.callbackOn) return "Pick when to call back.";
    if (form.callbackOn < today) return "The call-back date cannot be in the past.";
  }
  if (form.outcome === "NotInterested") {
    if (!form.reasonId) return "Pick why they are not interested.";
    // Release V8 · Competitor losses: form.competitor comes from the shared CompetitorPicker
    if (Number(form.reasonId) === Number(competitorReasonId) && !isCompetitorChosen(form.competitor)) {
      return `${COMPETITOR_REQUIRED_MESSAGE}.`;
    }
  }
  return "";
}

/** The request body for SaveCallOutcome. */
export function toLogCallBody(form, competitorReasonId) {
  const body = { outcome: form.outcome, reply: (form.reply || "").trim() || undefined };
  if (form.outcome === "Callback") body.callbackOn = form.callbackOn;
  if (form.outcome === "NotInterested") {
    body.reasonId = Number(form.reasonId);
    if (Number(form.reasonId) === Number(competitorReasonId)) {
      if (form.competitor?.competitorId != null) body.competitorId = Number(form.competitor.competitorId);
      else body.otherCompetitor = (form.competitor?.otherCompetitor || "").trim();
    }
  }
  return body;
}

/** Percent of called contacts that became leads; "–" when none were called. */
export function conversion(leads, called) {
  return called > 0 ? `${Math.round((leads / called) * 100)}%` : "–";
}

/** Bars for "Why not interested" / "Lost to competitors": width relative to the biggest. */
export function toBars(items) {
  const list = Array.isArray(items) ? items : [];
  const max = Math.max(1, ...list.map((item) => item.count));
  return list.map((item) => ({ ...item, width: `${Math.round((item.count / max) * 100)}%` }));
}

/** "Assigned in" choices for the report, as { from, to } (to = today). */
export function reportRanges(today = isoDay()) {
  const [year, month] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthStart = isoDay(new Date(year, month - 2, 1));
  const lastMonthEnd = addDays(monthStart, -1);
  return [
    { value: "all", label: "Any time", from: "", to: "" },
    { value: "7", label: "Last 7 days", from: addDays(today, -6), to: today },
    { value: "month", label: "This month", from: monthStart, to: today },
    { value: "lastMonth", label: "Last month", from: lastMonthStart, to: lastMonthEnd },
    { value: "90", label: "Last 90 days", from: addDays(today, -89), to: today },
  ];
}

/** How a batch shares its contacts, in words. */
export function shareModeText(batch) {
  switch (batch.shareMode) {
    case "batches":
      return `${batch.batchSize || "?"} each, the rest as they finish`;
    case "equal":
      return "equal split";
    case "custom":
      return "custom numbers";
    default:
      return "one person";
  }
}

/** The "Handing out" status of a batch. */
export function batchStatus(batch) {
  if (!batch.total && !batch.waiting) return { label: "All taken back", tone: "neutral", canStop: false };
  if (batch.stoppedAt) return { label: "Stopped", tone: "neutral", canStop: false };
  if (batch.waiting > 0) {
    const of = batch.total ? ` of ${batch.total}` : "";
    return { label: `${batch.waiting}${of} not given yet`, tone: "open", canStop: true };
  }
  if (batch.total > 0 && batch.toCall === 0) return { label: "Finished", tone: "confirmed", canStop: false };
  return { label: "All given", tone: "neutral", canStop: false };
}

/**
 * What the lead form needs to open pre-filled for this contact (React Router location.state).
 * The lead is created by the signed-in caller; the API links it to the call by mobile number.
 */
export function leadFormState(row, enquirySourceId) {
  return {
    callOutreach: {
      assignmentId: row.assignmentId,
      leadId: row.leadId,
      mobileNo: (row.mobileNo || "").trim(),
      mobileCountryCode: (row.mobileCountryCode || "").trim() || "+91",
      name: row.name || "",
      enquirySourceId: enquirySourceId || null,
      returnTo: MY_CALLS_ROUTE,
    },
  };
}

/**
 * "Take back all" for one person or batch: only contacts from batches the viewer assigned can be taken back.
 * mine = open contacts the viewer assigned; others = names of who assigned the rest.
 * Returns { canTake: false, text } when none are the viewer's (say so, do nothing), else the question to ask.
 */
export function takeBackAllText({ name, total, mine, others, isBatch }) {
  const plural = (n) => (n === 1 ? "contact" : "contacts");
  const whose = isBatch ? `in "${name}"` : `with ${name}`;
  if (!mine) {
    return {
      canTake: false,
      text: `The ${total} open ${plural(total)} ${whose} were assigned by ${others || "someone else"}.\n\nOnly the person who assigned them can take them back.`,
    };
  }
  const rest = total - mine;
  return {
    canTake: true,
    text: `Take back the ${mine} open ${plural(mine)} you assigned ${isBatch ? `in "${name}"` : `to ${name}`}?\n\n` +
      "They go back to Not assigned. Calls already logged stay in the history." +
      (rest > 0 ? `\n\nThe other ${rest} ${plural(rest)} ${rest === 1 ? "was" : "were"} assigned by ${others || "someone else"} and stay ${whose}.` : ""),
  };
}

/**
 * Release V8 (2026-12-19): the Add staff preview. Open contacts per person now and after adding someone,
 * in the same order the API moves them (AddStaffToBatchAsync): round by round, from whoever has the most open.
 *   mode "waiting": the new person gets `count` of the contacts not given yet.
 *   mode "rebalance": `count` never-called contacts move to them from the others.
 */
export function previewShare({ contacts, memberIds, newUserId, mode, count, waiting }) {
  const lower = (v) => String(v || "").toLowerCase();
  const people = new Map();
  const touch = (userId, name) => {
    const key = lower(userId);
    if (!people.has(key)) people.set(key, { userId, name: name || userId, now: 0, movable: 0, inBatch: memberIds.has(key) });
    else if (name && people.get(key).name === people.get(key).userId) people.get(key).name = name;
    return people.get(key);
  };
  memberIds.forEach((id) => touch(id));
  contacts.forEach((c) => {
    if ((c.state !== "todo" && c.state !== "callback") || !c.assignedTo) return;
    const p = touch(c.assignedTo, c.assignedToName);
    p.now += 1;
    if (c.state === "todo" && !c.lastCallAt && !(c.history || []).length) p.movable += 1;
  });
  const change = new Map();
  let waitingAfter = waiting;
  const target = lower(newUserId);
  if (target) touch(newUserId); // the new person has a row even before they hold anything
  if (target && count > 0) {
    if (mode === "waiting") {
      const given = Math.min(count, waiting);
      change.set(target, given);
      waitingAfter = waiting - given;
    } else {
      // Same order as the API: round by round, from whoever has the most open
      const steps = [];
      people.forEach((p, key) => {
        if (key === target) return;
        for (let rn = 1; rn <= p.movable; rn += 1) steps.push({ key, rn, n: p.now });
      });
      steps.sort((a, b) => a.rn - b.rn || b.n - a.n || a.key.localeCompare(b.key));
      steps.slice(0, count).forEach((step) => {
        change.set(step.key, (change.get(step.key) || 0) - 1);
        change.set(target, (change.get(target) || 0) + 1);
      });
    }
  }
  const rows = [...people.entries()].map(([key, p]) => ({ ...p, key, change: change.get(key) || 0, isNew: key === target }));
  rows.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.now - a.now || String(a.name).localeCompare(String(b.name)));
  return { rows, waitingAfter };
}

/**
 * Release V8 (2026-12-19): the Give to table. Works out, for each person, which ticked contacts they end up with,
 * and their open calls now and after.
 *   ticked: [{ assignmentId, assignedTo, state }]  (open: todo/callback; closed ones reopen with whoever gets them)
 *   people: [{ userId, name, openNow }]            (rows of the table, in order)
 *   mode "one": everything to `chosen` (a userId); "equal": split evenly between `chosen` (array of userIds),
 *   the extra ones going to whoever has the fewest open calls; "custom": `custom[userId]` = how many each gets.
 * Contacts a person already holds stay with them where their share allows, so nothing moves needlessly.
 */
export function planGive({ ticked, people, mode, chosen, custom = {} }) {
  const lower = (v) => String(v || "").toLowerCase();
  const isOpen = (c) => c.state === "todo" || c.state === "callback";
  const total = ticked.length;
  const share = new Map(people.map((p) => [lower(p.userId), 0]));

  if (mode === "one") {
    if (chosen && share.has(lower(chosen))) share.set(lower(chosen), total);
  } else if (mode === "equal") {
    const picked = people.filter((p) => (chosen || []).some((id) => lower(id) === lower(p.userId)));
    if (picked.length) {
      const base = Math.floor(total / picked.length);
      let extra = total - base * picked.length;
      [...picked].sort((a, b) => (a.openNow || 0) - (b.openNow || 0) || String(a.name).localeCompare(String(b.name)))
        .forEach((p) => {
          share.set(lower(p.userId), base + (extra > 0 ? 1 : 0));
          extra -= 1;
        });
    }
  } else {
    people.forEach((p) => {
      const n = Math.floor(Number(custom[p.userId]) || 0);
      share.set(lower(p.userId), Math.max(0, n));
    });
  }

  const given = [...share.values()].reduce((sum, n) => sum + n, 0);
  let problem = "";
  if (given === 0) problem = mode === "one" ? "Pick who gets them." : mode === "equal" ? "Tick at least one person to share between." : "Enter how many each person gets.";
  else if (given < total) problem = `${total - given} still to give: the numbers must add up to ${total}.`;
  else if (given > total) problem = `That is ${given - total} too many: only ${total} are ticked.`;

  // Who gets which: first the ones they already hold, then the rest in ticked order
  const ids = new Map([...share.keys()].map((k) => [k, []]));
  const left = [];
  ticked.forEach((c) => {
    const holder = lower(c.assignedTo);
    if (isOpen(c) && ids.has(holder) && ids.get(holder).length < share.get(holder)) ids.get(holder).push(c.assignmentId);
    else left.push(c);
  });
  share.forEach((n, key) => {
    while (ids.get(key).length < n && left.length) ids.get(key).push(left.shift().assignmentId);
  });

  const byId = new Map(ticked.map((c) => [c.assignmentId, c]));
  const rows = people.map((p) => {
    const key = lower(p.userId);
    const mine = ids.get(key) || [];
    const comesIn = mine.filter((id) => !(isOpen(byId.get(id)) && lower(byId.get(id).assignedTo) === key)).length;
    const goesOut = ticked.filter((c) => isOpen(c) && lower(c.assignedTo) === key && !mine.includes(c.assignmentId)).length;
    const now = p.openNow || 0;
    return { ...p, share: share.get(key) || 0, comesIn, goesOut, change: comesIn - goesOut, after: now + comesIn - goesOut };
  });
  const splits = problem ? [] : rows.filter((r) => r.share > 0).map((r) => ({ userId: r.userId, assignmentIds: ids.get(lower(r.userId)) }));
  return { rows, total, given, problem, splits };
}

/**
 * Release V8 (2026-12-21): how a batch ended, for the Completed tab and the batch page.
 * Returns short lines like "Stopped by Gayatri Patil · 21 Dec" and "34 taken back by Gayatri Patil · 21 Dec".
 */
export function batchEndedLines(batch, today = isoDay()) {
  const lines = [];
  const who = (name, id) => name || id || "someone";
  if (batch.stoppedAt) {
    lines.push(`Stopped by ${who(batch.stoppedByName, batch.stoppedBy)} · ${shortDay(batch.stoppedAt, today)}`);
  }
  if (batch.takenBack > 0) {
    const when = batch.takenBackAt ? ` · ${shortDay(batch.takenBackAt, today)}` : "";
    lines.push(`${batch.takenBack} taken back by ${who(batch.takenBackByName, batch.takenBackBy)}${when}`);
  }
  if (!lines.length && batch.total > 0 && !batch.toCall && !batch.waiting) lines.push("Every contact called");
  return lines;
}
