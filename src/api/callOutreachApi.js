// Release V8 · Call Outreach (2026-12-17)
// Backend: GirikandHolidays/Controllers/CallOutreachController.cs (each call checks a CallOutreach permission).
import config from "../config";

const CALL_OUTREACH_URL = `${config.apiUrl}/CallOutreach`;

async function request(path, token, signal, body) {
  if (!token) throw new Error("Please log in again to open Call Outreach.");

  const response = await fetch(`${CALL_OUTREACH_URL}${path}`, {
    signal,
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    const fieldMessages = body?.errors ? Object.values(body.errors).flat().filter(Boolean) : [];
    const message =
      fieldMessages.join("\n") ||
      body?.detail ||
      body?.title ||
      (typeof body === "string" ? body : "") ||
      // A server error's raw text (stack trace) is for the API log, not for the screen
      (response.status >= 500 ? "Something went wrong on the server. Please try again, or tell IT if it keeps happening." : text) ||
      (response.status === 403
        ? "You do not have access to Call Outreach."
        : `Call Outreach request failed (${response.status}).`);
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

/** Builds the query string; empty filters are left out. */
export function buildCallOutreachQuery(filters) {
  const query = new URLSearchParams();
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    const text = String(value).trim();
    if (text !== "") query.set(key, text);
  });
  return query.toString();
}

/** One page of people plus the counts for each quick filter. */
export function getCallOutreachContacts(filters, token, signal) {
  return request(`/GetContactsForOutreach?${buildCallOutreachQuery(filters)}`, token, signal);
}

/** Every enquiry (all categories and statuses) of the person who owns this lead. */
export function getCallOutreachTravels(leadId, token, signal) {
  return request(`/GetContactTravelHistory/${encodeURIComponent(leadId)}`, token, signal);
}

/** Verticals for the "Enquiry type" filter: [{ id, name }] from CRMMaster.LeadCategoryMaster. */
export function getEnquiryTypesForFilter(token, signal) {
  return request("/GetEnquiryTypesForFilter", token, signal);
}

export function getCallOutreachCities(token, signal) {
  return request("/GetContactCities", token, signal);
}

/** Staff who report to me (directly or through their lead), with their pending calls. */
export function getCallOutreachTeam(token, signal) {
  return request("/GetMyTeamForAssigning", token, signal);
}

/**
 * Hands people to staff. body: { leadIds | selectAllMatching, userIds, shareMode,
 * batchSize, evenOutWorkload, callBy, note, batchName, maxTries (0 = no limit) }. Returns who got how many.
 */
export function assignCallOutreach(body, token, signal) {
  return request("/AssignContactsToStaff", token, signal, body);
}

/** What I may do: { canAssign, canViewReport, canManage, canMakeCalls, canViewAll }. */
export function getMyCallOutreachPermissions(token, signal) {
  return request("/GetMyCallOutreachPermissions", token, signal);
}

/** Lost reasons (ReasonMaster), competitors and the "Call Outreach" enquiry source id. */
export function getCallOutcomeLookups(token, signal) {
  return request("/GetCallOutcomeLookups", token, signal);
}

/** My contacts to call: { rows, leadsLinked, newlyGiven }. */
export function getMyAssignedCalls(token, signal) {
  return request("/GetMyAssignedCalls", token, signal);
}

/** body: { outcome, reply, callbackOn, reasonId, competitorId, otherCompetitor }. */
export function saveCallOutcome(assignmentId, body, token, signal) {
  return request(`/SaveCallOutcome/${encodeURIComponent(assignmentId)}`, token, signal, body);
}

/** filters: { from, to, branchId }. Cards, people, why not interested, competitors, my access. */
export function getOutreachReportSummary(filters, token, signal) {
  return request(`/GetOutreachReportSummary?${buildCallOutreachQuery(filters)}`, token, signal);
}

export function getOutreachBatchList(filters, token, signal) {
  return request(`/GetOutreachBatchList?${buildCallOutreachQuery(filters)}`, token, signal);
}

export function getOutreachBatchContacts(batchId, token, signal) {
  return request(`/GetOutreachBatchContacts/${encodeURIComponent(batchId)}`, token, signal);
}

export function getStaffMemberCalls(userId, token, signal) {
  return request(`/GetStaffMemberCalls/${encodeURIComponent(userId)}`, token, signal);
}

/** body: { assignmentIds } */
export function takeBackAssignedContacts(body, token, signal) {
  return request("/TakeBackAssignedContacts", token, signal, body);
}

/** body: { batchId } or { staffUserId }: every open contact of the batch / the person goes back to not assigned. */
export function takeBackAllOpenContacts(body, token, signal) {
  return request("/TakeBackAllOpenContacts", token, signal, body);
}

/** "Create lead" pressed: only an enquiry saved after this counts as the contact's lead. */
export function markLeadFormOpenedForCall(assignmentId, token, signal) {
  return request(`/MarkLeadFormOpenedForCall/${encodeURIComponent(assignmentId)}`, token, signal, {});
}

/** body: { assignmentIds, toUserId, dueOn } */
export function moveContactsToAnotherStaff(body, token, signal) {
  return request("/MoveContactsToAnotherStaff", token, signal, body);
}

/** Release V8: filters { from, to, branchId }: every contact given in the period, across staff and batches. */
export function getContactsByCallResult(filters, token, signal) {
  return request(`/GetContactsByCallResult?${buildCallOutreachQuery(filters)}`, token, signal);
}

/** Release V8, body: { assignmentIds, toUserId, dueOn }: open ones move, closed ones reopen, onto that person's To call list. */
export function giveContactsToStaff(body, token, signal) {
  return request("/GiveContactsToStaff", token, signal, body);
}

/** Release V8, body: { batchId, batchName, callBy, note, applyToAllOpen }: the batch's call-by date and note. */
export function updateBatchCallByAndNote(body, token, signal) {
  return request("/UpdateBatchCallByAndNote", token, signal, body);
}

/** Release V8, body: { batchId, userId, mode: "waiting" | "rebalance", count }: someone joins an existing batch. */
export function addStaffToBatch(body, token, signal) {
  return request("/AddStaffToBatch", token, signal, body);
}

/** body: { assignmentIds, dueOn } */
export function reopenClosedContacts(body, token, signal) {
  return request("/ReopenClosedContacts", token, signal, body);
}

export function stopBatchHandout(batchId, token, signal) {
  return request(`/StopBatchHandout/${encodeURIComponent(batchId)}`, token, signal, {});
}
