// Release V8 · Competitor losses (2026-12-19): calls to api/Competitors
// (GirikandHolidays/Controllers/CompetitorsController.cs). Every call sends the login token.
import config from "../config";

const COMPETITORS_URL = `${config.apiUrl}/Competitors`;

async function request(path, token, { method = "GET", body, signal } = {}) {
  if (!token) throw new Error("Please log in again.");
  const response = await fetch(`${COMPETITORS_URL}${path}`, {
    method,
    signal,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new Error(data?.message || data?.detail || data?.title ||
      (response.status === 401 ? "Please log in again." : `Competitor request failed (${response.status}).`));
    error.status = response.status;
    throw error;
  }
  return data;
}

/** Analytics: the competitor of each of these enquiries ({ categoryName, categoryId }), only those recorded. */
export const getCompetitorsForLostEnquiries = (enquiries, token, signal) =>
  request("/GetCompetitorsForLostEnquiries", token, { method: "POST", body: { enquiries }, signal });

/** Active competitors for the pickers: [{ id, name, addedAutomatically }]. */
export const getActiveCompetitorList = (token, signal) => request("/GetActiveCompetitorList", token, { signal });

/** { exact, suggestions, usesSoFar, neededUses } for a typed company name. */
export const findMatchingCompetitors = (name, token, signal) =>
  request(`/FindMatchingCompetitors?name=${encodeURIComponent(name)}`, token, { signal });

/** Master Settings: [{ first, second, keepId }] pairs that look like one company. */
export const getPossibleDuplicateCompetitors = (token, signal) => request("/GetPossibleDuplicateCompetitors", token, { signal });

/** Moves mergeId's records to intoId and switches mergeId off. { success, message }. */
export const mergeDuplicateCompetitors = (mergeId, intoId, token) =>
  request("/MergeDuplicateCompetitors", token, { method: "POST", body: { mergeId, intoId } });

/** "Not the same": the pair is not suggested again. */
export const markCompetitorsAsDifferent = (firstId, secondId, token) =>
  request("/MarkCompetitorsAsDifferent", token, { method: "POST", body: { firstId, secondId } });

/** Picker value: { competitorId, otherCompetitor, label }. Chosen = a listed competitor, or a new name the user confirmed. */
export const EMPTY_COMPETITOR = { competitorId: null, otherCompetitor: "", label: "" };
export const isCompetitorChosen = (value) => !!value && (value.competitorId != null || !!value.otherCompetitor?.trim());
export const COMPETITOR_REQUIRED_MESSAGE = "Enter which company they booked with";
