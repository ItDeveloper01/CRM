// Release V8 · Reminders: the Update / View Lead window that every "eye" of a reminder opens, in the left REMINDERS
// panel and in the right panel. Mounted once by the sidebar, so it also works while the sidebar is collapsed.
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import config from "../config";
import UpdateLeadsModal from "../UpdateLeadsModal";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { OPEN_REMINDER_LEAD_EVENT } from "./customReminderApi";

export default function ReminderLeadWindow() {
  const { user: sessionUser } = useGetSessionUser();
  const { showMessage } = useMessageBox();
  const [shown, setShown] = useState(null); // { lead, mode, viewAllLeads }
  const openRef = useRef(null);

  // What /TempLead/GetReminderLead needs: the enquiry the reminder was added from. When that is not known
  // and the customer has several, the customer opens with the list of their leads, as for a birthday.
  const customReminderAsLeadRequest = (r) => ({
    id: r.customId, eventType: "Custom", entityType: "Custom",
    vertical: r.enquiryId ? r.enquiryCategoryName : "Personal", entityId: r.enquiryId || r.leadId,
    userId: String(sessionUser?.user?.id), offsetDays: 0, triggerDate: r.reminderDate, eventDate: r.reminderDate,
    statusName: "Pending", fName: "-", lName: "-", message: "-", sourceField: "User", mobileNo: 0,
  });

  openRef.current = async (reminder) => {
    let lead = null;
    try {
      const response = await axios.post(`${config.apiUrl}/TempLead/GetReminderLead`,
        reminder.isCustom ? customReminderAsLeadRequest(reminder) : reminder,
        { headers: { Authorization: `Bearer ${sessionUser?.token}` } });
      lead = response.data;
    } catch (error) {
      console.error("Error fetching the lead of a reminder", error);
    }
    if (!lead?.leadID) {
      showMessage("The lead of this reminder could not be opened.", MESSAGE_TYPES.ERROR);
      return;
    }
    setShown({
      lead,
      mode: Number(lead.categoryStatus) === 1 ? "edit" : "view",
      viewAllLeads: reminder.isCustom ? !reminder.enquiryId : reminder.vertical?.toLowerCase() === "personal",
    });
  };

  useEffect(() => {
    const open = (event) => openRef.current(event.detail);
    window.addEventListener(OPEN_REMINDER_LEAD_EVENT, open);
    return () => window.removeEventListener(OPEN_REMINDER_LEAD_EVENT, open);
  }, []);

  if (!shown) return null;
  return (
    <UpdateLeadsModal parent="Reminder Panel" isOpen onClose={() => setShown(null)} lead={shown.lead} mode={shown.mode}
      viewAllLeads={shown.viewAllLeads} isGenerateNewLeadAllowed={false} />
  );
}
