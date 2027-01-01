// Release V9 · FIT quote requests (2026-12-26)
export const MY_QUOTE_REQUESTS_ROUTE = "/MyQuoteRequests";
export const MAX_CHANGE_NOTE = 500;

export const QUOTE_STATUS = {
  Requested: { label: "Requested", className: "bg-blue-50 text-blue-700" },
  InProgress: { label: "In progress", className: "bg-amber-50 text-amber-800" },
  QuestionSent: { label: "Question from Operations", className: "bg-purple-50 text-purple-700" },
  QuoteReceived: { label: "Quote received", className: "bg-green-50 text-green-700" },
  Sending: { label: "Sending", className: "bg-gray-100 text-gray-700" },
  Failed: { label: "Email failed", className: "bg-red-50 text-red-700" },
  Sent: { label: "Sent", className: "bg-green-50 text-green-700" },
};

// Release V9 · one entry of the conversation
export const messageTitle = ({ messageType, isRevision }) =>
  ({ Quotation: "Quotation", Question: "Needs an answer", Reply: "Message", Answer: "Message" }[messageType] || (isRevision ? "Revised request" : "Quote request"));

/** The text of a message on one line, without formatting */
export const textPreview = (text) => {
  if (!text) return "";
  const document = new DOMParser().parseFromString(text.replace(/<\/(p|li)>|<br\s*\/?>/g, " $&"), "text/html"); // runs nothing and loads nothing
  return document.body.textContent.replace(/\s+/g, " ").trim();
};

/** FIT Domestic; with the quote feature on also FIT International. */
export const canRequestQuote = (leadName, holidayLead, isModuleOn) =>
  leadName?.toLowerCase() === "holiday" &&
  holidayLead?.leadType === "FIT" &&
  (holidayLead?.tripType === "Domestic" || (isModuleOn && holidayLead?.tripType === "International"));

/** "" when fine. After a request was sent, Operations must be told what changed. */
export const changeNoteError = (isRequested, sentCount, note) =>
  isRequested && sentCount > 0 && !note?.trim() ? "Write what changed since the last request." : "";

/**
 * The message after saving a lead. savedText: "Lead updated" or "Lead saved".
 * quoteRequest: { sent, message } from the server; empty when no quote was requested with this save.
 */
export const leadSavedMessage = (savedText, quoteRequest) => {
  if (!quoteRequest) return `${savedText}.`;
  return `${savedText}${quoteRequest.sent ? " and mail sent" : ", but mail failed"}.\n${quoteRequest.message}`;
};

/** A date without a time: "2027-01-15" */
export const formatDate = (value) => new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export const formatDateTime = (value) =>
  new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });

// FT number settings: the same limits as FTNumberSettingsService on the server
export const FT_PREFIX_MAX = 20;
export const FT_SERIAL_DIGITS_MAX = 8;

export const ftPrefixError = (prefix) =>
  /^[A-Za-z/-]{1,20}$/.test(prefix.trim()) ? "" : "Use 1 to 20 letters, - or /, without spaces or digits.";

/** The first number of this month with these settings, e.g. FT122026001 */
export const ftNumberExample = ({ prefix, serialDigits }, date = new Date()) =>
  `${prefix.trim()}${String(date.getMonth() + 1).padStart(2, "0")}${date.getFullYear()}${"1".padStart(serialDigits, "0")}`;
