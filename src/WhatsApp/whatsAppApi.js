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

// Release V8 · WhatsApp: how this computer opens chats ("app" or "web"), remembered in this browser.
// Per computer on purpose: the WhatsApp app may be installed on one computer and not on another.
const OPEN_CHOICE_KEY = "girikand_whatsapp_open_with";

/** "app", "web" or null when the user has not chosen yet. */
export function getWhatsAppOpenChoice() {
  try {
    const value = window.localStorage.getItem(OPEN_CHOICE_KEY);
    return value === "app" || value === "web" ? value : null;
  } catch {
    return null;
  }
}

/** Remember "app" or "web"; null forgets the choice (the button shows the options again). */
export function setWhatsAppOpenChoice(choice) {
  try {
    if (choice === "app" || choice === "web") window.localStorage.setItem(OPEN_CHOICE_KEY, choice);
    else window.localStorage.removeItem(OPEN_CHOICE_KEY);
  } catch {
    // storage blocked: the options are simply shown each time
  }
}
