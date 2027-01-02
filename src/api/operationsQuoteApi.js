// Release V9 · Operations quote requests (2026-12-26): calls to api/OperationsQuotes
// (GirikandCRMOperations/Controllers/OperationsQuotesController.cs). The server takes the user from the login token.
import config from "../config";
import { downloadQuoteFile, toForm } from "./quoteFiles";

const OPERATIONS_QUOTES_URL = `${config.operationsUrl}/OperationsQuotes`;

async function request(path, token, { method = "GET", signal, body } = {}) {
  if (!token) throw new Error("Please log in again.");
  const headers = { Authorization: `Bearer ${token}` };
  const isForm = body instanceof FormData; // the browser sets its Content-Type
  if (body && !isForm) headers["Content-Type"] = "application/json";
  const response = await fetch(`${OPERATIONS_QUOTES_URL}${path}`, { method, signal, headers, body: isForm ? body : body && JSON.stringify(body) });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(data?.message ||
      (response.status === 401 ? "Please log in again." : `The server could not complete this (${response.status}).`));
  }
  return data;
}

/**
 * isTeam: the requests of the user's team, or of all teams (permission ViewTeam or ViewAll), else those given to the user.
 * team: the manager of one team, for those who see all.
 * { items: [{ id, ftNumber, guestName, destination, requestedBy, receivedOn, lastMessageOn, isRevised, status, assignedTo, assignedToName, teamName }],
 *   total, page, pageSize, statusCounts, unassigned, workload: [{ userId, name, open, total, isAvailable, teamName }], canAssign, canManageDistribution, teams: [{ userId, name }] }
 */
export const getOperationsQuotes = (isTeam, verticleId, { search, status, assignedTo, team, page }, token, signal) => {
  const query = new URLSearchParams({ verticleId: String(verticleId), page: String(page) });
  Object.entries({ search, status, assignedTo, team }).forEach(([key, value]) => { if (value) query.set(key, value); });
  return request(`/${isTeam ? "GetTeamQuotes" : "GetMyQuotes"}?${query}`, token, { signal });
};

/** Trip facts, the conversation (oldest first) and assignments. A new request opened by the person who has it becomes In progress. */
export const openQuote = (id, token) => request(`/OpenQuote/${id}`, token, { method: "POST" });

/** The request as sent, without the guest's contact: { subject, sentByName, sentOn, htmlBody } */
export const getRequestCopy = (messageId, token, signal) => request(`/GetRequestCopy/${messageId}`, token, { signal });

/** type: "Quotation" (needs a file), "Question" (needs an answer) or "Reply". text: HTML of the rich text box. Returns { sent, message } */
export const sendQuoteReply = (quoteRequestId, type, text, files, token) =>
  request("/Reply", token, { method: "POST", body: toForm({ quoteRequestId, type, text }, files) });

/** Manager: approves a waiting quotation, or returns it with a note. Returns { sent, message } */
export const reviewQuotation = (messageId, approve, note, token) =>
  request("/ReviewQuotation", token, { method: "POST", body: { messageId, approve, note: note || null } });

/** { sent, message } */
export const resendQuoteReply = (messageId, token) => request(`/ResendReply/${messageId}`, token, { method: "POST" });

export const downloadOperationsQuoteFile = (file, token) => downloadQuoteFile(`${OPERATIONS_QUOTES_URL}/GetFile/${file.id}`, file.fileName, token);

/** To a person, or to a team: its settings then decide who gets it. Neither takes the request back. Returns { message } */
export const assignQuote = (quoteRequestId, { userId, teamManagerId }, token) =>
  request("/AssignQuote", token, { method: "POST", body: { quoteRequestId, userId: userId || null, teamManagerId: teamManagerId || null } });

/** Returns { message } */
export const distributeUnassigned = (verticleId, token) => request(`/DistributeUnassigned/${verticleId}`, token, { method: "POST" });

/**
 * managerId "": between the managers for those who may set that, else the user's own team.
 * { verticleId, managerId, shareMode, lastUserId, keepTeams, canShareBetweenManagers, teams: [{ userId, name }], withoutManager: [name],
 *   members: [{ userId, name, ratio, isAvailable, backOn, requiresApproval, currentWeight, teamSize }] }
 */
export const getDistribution = (verticleId, managerId, token, signal) =>
  request(`/GetDistribution?${new URLSearchParams({ verticleId: String(verticleId), ...(managerId ? { managerId } : {}) })}`, token, { signal });

/** Returns the saved settings */
export const saveDistribution = (settings, token) => request("/SaveDistribution", token, { method: "POST", body: settings });
