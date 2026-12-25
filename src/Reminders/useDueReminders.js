// Release V8 · Custom reminders (2026-12-24): everything due for the sidebar: birthday / passport reminders
// (as before) plus the user's own. If one list cannot be read, the other still shows.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import config from "../config";
import { useGetSessionUser } from "../SessionContext";
import { REMINDERS_CHANGED_EVENT, formatReminderDate, getMyCustomReminderAccess, getMyDueCustomReminders, reminderLine, todayText } from "./customReminderApi";

/** A custom reminder in the shape the sidebar cards use. */
const toCard = (r) => {
  const overdue = r.reminderDate < todayText();
  const text = [reminderLine(r), r.message].filter(Boolean).join(" ");
  return {
    id: `custom-${r.id}`,
    customId: r.id,
    isCustom: true,
    eventType: r.reminderTypeName,
    fName: r.leadName || "",
    lName: "",
    mobileNo: r.leadMobile || "",
    message: overdue ? `${text} (since ${formatReminderDate(r.reminderDate)})` : text,
    offsetDays: overdue ? 0 : 2, // the card is red from 1 downwards
    leadId: r.leadId,
    enquiryCategoryName: r.enquiryCategoryName,
    enquiryId: r.enquiryId,
    reminderDate: r.reminderDate,
    isToday: r.reminderDate === todayText(),
    isOverdue: overdue,
  };
};

export function useDueReminders() {
  const { user: sessionUser } = useGetSessionUser();
  const [reminders, setReminders] = useState([]);
  const userId = sessionUser?.user?.id;
  const token = sessionUser?.token;

  const reload = useCallback(async () => {
    if (!userId) return;
    const [generated, custom] = await Promise.allSettled([
      axios.get(`${config.apiUrl}/Reminders/GetReminders`, { params: { userID: userId } }),
      getMyDueCustomReminders(token),
    ]);
    if (generated.status === "rejected") console.error("Error fetching reminders", generated.reason);
    if (custom.status === "rejected") console.error("Error fetching custom reminders", custom.reason);
    setReminders([
      ...(custom.status === "fulfilled" ? (custom.value || []).map(toCard) : []),
      ...(generated.status === "fulfilled" ? generated.value.data || [] : []),
    ]);
  }, [userId, token]);

  useEffect(() => {
    reload();
    window.addEventListener(REMINDERS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(REMINDERS_CHANGED_EVENT, reload);
  }, [reload]);

  return { reminders, setReminders };
}

/** True when the user may add and edit reminders (Reminders.ManageCustom). */
export function useCanManageReminders() {
  const { user: sessionUser } = useGetSessionUser();
  const token = sessionUser?.token;
  const [canManage, setCanManage] = useState(false);
  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    getMyCustomReminderAccess(token)
      .then((access) => { if (active) setCanManage(!!access?.canManage); })
      .catch((error) => console.error("Reminder permission not read", error));
    return () => { active = false; };
  }, [token]);
  return canManage;
}

/** Red count on the bell of the collapsed sidebar. */
export function DueReminderCount() {
  const { reminders } = useDueReminders();
  if (reminders.length === 0) return null;
  return (
    <span
      aria-label={`${reminders.length} reminders due`}
      className="absolute top-0 right-0 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center border-2 border-white"
    >
      {reminders.length}
    </span>
  );
}
