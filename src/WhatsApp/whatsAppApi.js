// Release V8 · WhatsApp: calls to api/WhatsApp (GirikandHolidays/Controllers/WhatsAppController.cs).
// Every call sends the login token. New WhatsApp features (sending messages, brochures) add their calls here.
import config from "../config";

const WHATSAPP_URL = `${config.apiUrl}/WhatsApp`;

async function request(path, token, signal) {
  if (!token) throw new Error("Please log in again to use WhatsApp.");
  const response = await fetch(`${WHATSAPP_URL}${path}`, { signal, headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const error = new Error(body?.detail || body?.title ||
      (response.status === 401 ? "Please log in again to use WhatsApp." : `WhatsApp request failed (${response.status}).`));
    error.status = response.status;
    throw error;
  }
  return response.json();
}

/** Chat links (app, WhatsApp Web, download) for a number on screen, e.g. the lead form's mobile number. */
export function getWhatsAppChatLinksForNumber({ countryCode, mobileNo, name }, token, signal) {
  const query = new URLSearchParams();
  if (countryCode) query.set("countryCode", countryCode);
  if (mobileNo) query.set("mobileNo", mobileNo);
  if (name) query.set("name", name);
  return request(`/GetWhatsAppChatLinksForNumber?${query}`, token, signal);
}

/** Chat links for a saved lead's mobile number. */
export function getWhatsAppChatLinksForLead(leadId, token, signal) {
  return request(`/GetWhatsAppChatLinksForLead/${encodeURIComponent(leadId)}`, token, signal);
}

/** Enough digits to try WhatsApp (the API does the real clean-up), so a button is not shown for an empty field. */
export function looksLikeWhatsAppNumber(mobileNo) {
  return String(mobileNo ?? "").replace(/\D/g, "").replace(/^0+/, "").length >= 6;
}
