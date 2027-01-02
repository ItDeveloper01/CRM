// Release V9 · FIT quote requests (2026-12-26): calls to api/QuoteRequests
// (GirikandHolidays/Controllers/QuoteRequestsController.cs). The server takes the user from the login token.
// A quote is requested by saving the lead with "Request quote" ticked (LeadsGeneration.jsx).
import config from "../config";
import { downloadQuoteFile, toForm } from "./quoteFiles";

const QUOTE_REQUESTS_URL = `${config.apiUrl}/QuoteRequests`;
const SALES_QUOTES_URL = `${config.operationsUrl}/SalesQuotes`;

async function request(path, token, { method = "GET", signal, body, url = QUOTE_REQUESTS_URL } = {}) {
  if (!token) throw new Error("Please log in again.");
  const headers = { Authorization: `Bearer ${token}` };
  const isForm = body instanceof FormData; // the browser sets its Content-Type
  if (body && !isForm) headers["Content-Type"] = "application/json";
  const response = await fetch(`${url}${path}`, { method, signal, headers, body: isForm ? body : body && JSON.stringify(body) });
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

/** { holidayLeadId, ftNumber, sentCount, canViewEmails, status, canMessage, guestName, tripType, destination, travelDate, assignedToName,
 *   messages: [{ id, messageType, isRevision, changeNote, text, deliveryStatus, sentByName, sentOn, canResend, files: [{ id, fileName, sizeBytes }] }] }, newest first */
export const getLeadQuoteRequests = (holidayLeadId, token, signal) =>
  request(`/GetLeadQuoteRequests?holidayLeadId=${holidayLeadId}`, token, { signal });

/** isTeam: those of the people who report to the user, or only requestedBy. { items: [{ holidayLeadId, ftNumber, guestName, tripType, destination, requestedBy, lastRequestedOn, lastMessageOn, sentCount, status }], total, page, pageSize } */
export const getMyQuoteRequests = ({ search, tripType, status, page, isTeam, requestedBy }, token, signal) => {
  const query = new URLSearchParams({ page: String(page) });
  Object.entries({ search, tripType, status, isTeam, requestedBy }).forEach(([key, value]) => { if (value) query.set(key, value); });
  return request(`/GetMyQuoteRequests?${query}`, token, { signal });
};

/** The exact copy: { id, subject, to, cc, sentByName, sentOn, deliveryStatus, htmlBody } */
export const getQuoteEmail = (messageId, token, signal) => request(`/GetQuoteEmail/${messageId}`, token, { signal });

/** { sent, message } */
export const resendQuoteEmail = (messageId, token) => request(`/ResendQuoteEmail/${messageId}`, token, { method: "POST" });

/** The people who report to the user: [{ userId, name }] */
export const getMyQuoteTeam = (token, signal) => request("/GetMyQuoteTeam", token, { signal });

// Release V9 · messages and files are in the Operations service (GirikandCRMOperations/Controllers/SalesQuotesController.cs)
/** text: HTML of the rich text box. Returns { sent, message } */
export const sendSalesMessage = (holidayLeadId, text, files, token) =>
  request("/SendMessage", token, { method: "POST", body: toForm({ holidayLeadId, text }, files), url: SALES_QUOTES_URL });

/** { sent, message } */
export const resendSalesMessage = (messageId, token) => request(`/ResendMessage/${messageId}`, token, { method: "POST", url: SALES_QUOTES_URL });

export const downloadSalesQuoteFile = (file, token) => downloadQuoteFile(`${SALES_QUOTES_URL}/GetFile/${file.id}`, file.fileName, token);

/** The quote feature on or off: { isOn } */
export const getQuoteModule = (token) => request("/GetQuoteModule", token);

/** Only for roles that can open Email Configurations. Returns { isOn } */
export const saveQuoteModule = (isOn, token) => request("/SaveQuoteModule", token, { method: "POST", body: { isOn } });

/** Admin > Email Configurations: [{ tripType, prefix, serialDigits }]. Only for roles that can open that page. */
export const getFTNumberSettings = (token, signal) => request("/GetFTNumberSettings", token, { signal });

/** Returns the saved settings */
export const saveFTNumberSettings = (settings, token) =>
  request("/SaveFTNumberSettings", token, { method: "POST", body: settings });
