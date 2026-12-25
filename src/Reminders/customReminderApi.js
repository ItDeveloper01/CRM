// Release V8 · Custom reminders (2026-12-24): calls to api/CustomReminders
// (GirikandHolidays/Controllers/CustomRemindersController.cs). The server takes the user from the login token.
import config from "../config";

const CUSTOM_REMINDERS_URL = `${config.apiUrl}/CustomReminders`;
/** Fired after any change, so the sidebar list refreshes. */
export const REMINDERS_CHANGED_EVENT = "crm:reminders-changed";
export const OPEN_REMINDERS_EVENT = "crm:open-reminders";
/** Opens the reminder panel on any page, without a lead; with an id, that reminder opens for editing. */
export const openMyReminders = (reminderId = null) =>
  window.dispatchEvent(new CustomEvent(OPEN_REMINDERS_EVENT, { detail: { reminderId } }));
export const OPEN_REMINDER_LEAD_EVENT = "crm:open-reminder-lead";
/** Opens the lead or contact of a reminder (ReminderLeadWindow.jsx): a card of the left panel. */
export const openReminderLead = (reminder) =>
  window.dispatchEvent(new CustomEvent(OPEN_REMINDER_LEAD_EVENT, { detail: reminder }));

async function request(path, token, { method = "GET", body } = {}) {
  if (!token) throw new Error("Please log in again.");
  const response = await fetch(`${CUSTOM_REMINDERS_URL}${path}`, {
    method,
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
    throw new Error(data?.message || Object.values(data?.errors || {}).flat()[0] ||
      (response.status === 401 ? "Please log in again." : `The reminder request failed (${response.status}).`));
  }
  if (method !== "GET") window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
  return data;
}

/** { canManage } */
export const getMyCustomReminderAccess = (token) => request("/GetMyCustomReminderAccess", token);
/** [{ id, name, contactDateField }]; contactDateField (BirthDate / AnniversaryDate) = the type takes its date from a contact */
export const getActiveReminderTypes = (token) => request("/GetActiveReminderTypes", token);
/** [{ id, reminderTypeId, reminderTypeName, reminderDate, createdAt, message, contactDateField, contactEventDate, statusName, leadId, leadName, leadMobile }] */
export const getMyOpenCustomReminders = (token) => request("/GetMyOpenCustomReminders", token);
/** Same rows, only those dated today or earlier. */
export const getMyDueCustomReminders = (token) => request("/GetMyDueCustomReminders", token);
/** [{ leadId, name, mobile, enquiries: [{ categoryId, categoryName, enquiryId, destination, createdAt }] }] of the user's Phone Book */
export const searchLeadsAndContacts = (search, token) =>
  request(`/SearchLeadsAndContacts?search=${encodeURIComponent(search)}`, token);
/** Birthday and anniversary: [{ leadId, contactName, contactDateField, savedDate, nextDate, automaticDaysBefore }] */
export const getContactReminderDates = (leadId, token) => request(`/GetContactReminderDates?leadId=${leadId}`, token);
/** reminders: [{ reminderTypeId, reminderDate, message, leadId, enquiryCategoryId?, enquiryId?, linkToNewestEnquiry? }]; all are saved or none. */
export const addMyCustomReminders = (reminders, token) =>
  request("/AddMyCustomReminders", token, { method: "POST", body: reminders });
export const updateMyCustomReminder = (id, reminder, token) =>
  request(`/UpdateMyCustomReminder/${id}`, token, { method: "PUT", body: reminder });
export const deleteMyCustomReminder = (id, token) =>
  request(`/DeleteMyCustomReminder/${id}`, token, { method: "DELETE" });
export const snoozeMyCustomReminder = (id, token) =>
  request(`/SnoozeMyCustomReminder/${id}`, token, { method: "PUT" });
export const completeMyCustomReminder = (id, token) =>
  request(`/CompleteMyCustomReminder/${id}`, token, { method: "PUT" });

const dateText = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
/** Today as yyyy-MM-dd in local time (toISOString would give yesterday early in the morning in India). */
export const todayText = () => dateText(new Date());
export const addDays = (value, days) => {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + days);
  return dateText(date);
};
export const daysBetween = (from, to) => Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000);

/** The fixed first line of a birthday or anniversary reminder, as it reads on that day; "" for other types. */
export const contactDateLine = ({ contactDateField, contactName, eventDate }, onDay = todayText()) => {
  if (!contactDateField || !eventDate) return "";
  const what = `${contactName || "this contact"}'s ${contactDateField === "BirthDate" ? "birthday" : "wedding anniversary"}`;
  const days = daysBetween(onDay, eventDate);
  if (days === 0) return `Today is ${what}.`;
  if (days === 1) return `Tomorrow is ${what}.`;
  return days > 1 ? `${what} is in ${days} days, on ${formatReminderDate(eventDate)}.` : `${what} was on ${formatReminderDate(eventDate)}.`;
};
/** The same line for a saved reminder, as of today. */
export const reminderLine = (r) => contactDateLine({ contactDateField: r.contactDateField, contactName: r.leadName, eventDate: r.contactEventDate });

export const formatReminderDate = (value) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
