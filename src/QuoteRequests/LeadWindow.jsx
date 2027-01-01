// Release V9 · Quote requests (2026-12-28): the lead form over the page, so the user comes back to the same conversation.
import axios from "axios";
import config from "../config";
import UpdateLeadsModal from "../UpdateLeadsModal";

/** The holiday lead as the lead form needs it. The API finds it from a reminder; only the vertical and id matter. */
export async function loadHolidayLead(holidayLeadId, user) {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await axios.post(`${config.apiUrl}/TempLead/GetReminderLead`, {
    id: 0, vertical: "HOLIDAY", eventType: "Quote", entityType: "Quote", entityId: holidayLeadId, userId: String(user?.user?.id ?? ""),
    offsetDays: 0, triggerDate: today, eventDate: today, statusName: "Pending", fName: "-", lName: "-", message: "-", sourceField: "User", mobileNo: 0,
  }, { headers: { Authorization: `Bearer ${user?.token}` } });
  if (!data?.leadID) throw new Error("The lead could not be opened.");
  return data;
}

export const isOpenLead = (lead) => Number(lead?.categoryStatus) === 1;

/** withQuote: "Request a revised quote" is already ticked. returnTo: the page after saving. */
export default function LeadWindow({ lead, withQuote, returnTo, onClose, onSaved }) {
  return (
    <UpdateLeadsModal parent="Quote requests" isOpen lead={lead} mode={isOpenLead(lead) ? "edit" : "view"} viewAllLeads={false}
      isGenerateNewLeadAllowed={false} onClose={onClose} onSaveSuccess={onSaved} startWithQuoteRequest={withQuote} returnTo={returnTo} />
  );
}
