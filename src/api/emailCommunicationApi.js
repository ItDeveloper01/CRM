// =====================================================================
// Email Communication (Administration) - API calls
// Uses the shared config.apiUrl and the session JWT, the same way the
// other CRM screens call the API. All endpoints are on CommunicationController.
// =====================================================================

import axios from "axios";
import config from "../config";

const COMMUNICATION_URL = `${config.apiUrl}/Communication`;

const authHeaders = (token, extra = {}) => {
  if (!token) {
    throw new Error("Authentication token not found. Please log in again.");
  }

  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
};

const jsonHeaders = (token) =>
  authHeaders(token, { "Content-Type": "application/json" });

// Reads { error } (ExceptionMiddleware), { message }, ASP.NET validation
// { errors } and plain-text responses.
export const getEmailApiErrorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  const data = error?.response?.data;

  if (typeof data === "string" && data.trim()) return data;
  if (data?.error) return data.error;
  if (data?.message || data?.Message) return data.message || data.Message;
  if (data?.errors) return Object.values(data.errors).flat().join(" ");
  if (data?.title) return data.title;
  if (error?.response?.status === 403) return "You do not have permission for this action.";
  if (error?.response?.status === 401) return "Your session has expired. Please log in again.";

  return error?.message || fallback;
};

// ---------------------------------------------------------------------
// Access, users, templates
// ---------------------------------------------------------------------

export const getAdministrativeEmailAccess = async (token) =>
  (await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailAccess`, { headers: jsonHeaders(token) })).data;

export const getAdministrativeEmailUsers = async (token) =>
  (await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailUsers`, { headers: jsonHeaders(token) })).data;

export const getAdministrativeEmailTemplates = async (token, includeInactive = false) =>
  (
    await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailTemplates`, {
      headers: jsonHeaders(token),
      params: { includeInactive },
    })
  ).data;

export const saveAdministrativeEmailTemplate = async (token, template) =>
  (await axios.post(`${COMMUNICATION_URL}/SaveAdministrativeEmailTemplate`, template, { headers: jsonHeaders(token) })).data;

export const setAdministrativeEmailTemplateStatus = async (token, id, isActive) =>
  axios.post(
    `${COMMUNICATION_URL}/SetAdministrativeEmailTemplateStatus`,
    { id, isActive },
    { headers: jsonHeaders(token) }
  );

export const deleteAdministrativeEmailTemplate = async (token, id) =>
  axios.delete(`${COMMUNICATION_URL}/DeleteAdministrativeEmailTemplate/${id}`, { headers: jsonHeaders(token) });

// ---------------------------------------------------------------------
// Send / drafts
// ---------------------------------------------------------------------

export const sendAdministrativeEmail = async (token, request) =>
  (await axios.post(`${COMMUNICATION_URL}/SendAdministrativeEmail`, request, { headers: jsonHeaders(token) })).data;

export const saveAdministrativeEmailDraft = async (token, request) =>
  (await axios.post(`${COMMUNICATION_URL}/SaveAdministrativeEmailDraft`, request, { headers: jsonHeaders(token) })).data;

export const getAdministrativeEmailDrafts = async (token) =>
  (await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailDrafts`, { headers: jsonHeaders(token) })).data;

export const deleteAdministrativeEmailDraft = async (token, id) =>
  axios.delete(`${COMMUNICATION_URL}/DeleteAdministrativeEmailDraft/${id}`, { headers: jsonHeaders(token) });

// ---------------------------------------------------------------------
// History
// ---------------------------------------------------------------------

export const getAdministrativeEmailHistory = async (token, filter) =>
  (
    await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailHistory`, {
      headers: jsonHeaders(token),
      params: filter,
    })
  ).data;

export const getAdministrativeEmailDetails = async (token, id) =>
  (await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailDetails/${id}`, { headers: jsonHeaders(token) })).data;

export const retryAdministrativeEmail = async (token, id) =>
  (await axios.post(`${COMMUNICATION_URL}/RetryAdministrativeEmail/${id}`, null, { headers: jsonHeaders(token) })).data;

// ---------------------------------------------------------------------
// Attachments / inline images
// ---------------------------------------------------------------------

// Uploads one file and reports progress (0-100) through onProgress.
export const uploadAdministrativeEmailFile = async (token, file, isInline, onProgress, fileName) => {
  const form = new FormData();
  form.append("files", file, fileName || file.name);
  form.append("isInline", isInline ? "true" : "false");

  const response = await axios.post(`${COMMUNICATION_URL}/UploadAdministrativeEmailAttachments`, form, {
    headers: authHeaders(token),
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });

  return response.data?.[0];
};

export const removeAdministrativeEmailAttachment = async (token, id) =>
  axios.delete(`${COMMUNICATION_URL}/RemoveAdministrativeEmailAttachment/${id}`, { headers: authHeaders(token) });

// Returns a Blob (the endpoint needs the JWT, so it cannot be a plain <img src>).
export const fetchAdministrativeEmailFile = async (token, { id, contentId }) =>
  (
    await axios.get(`${COMMUNICATION_URL}/GetAdministrativeEmailAttachment`, {
      headers: authHeaders(token),
      params: id ? { id } : { contentId },
      responseType: "blob",
    })
  ).data;
