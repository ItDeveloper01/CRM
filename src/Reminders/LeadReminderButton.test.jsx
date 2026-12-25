// Release V8 · Custom reminders: the floating button and panel of the lead form
import { createRef } from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import LeadReminderButton from "./LeadReminderButton";
import * as api from "./customReminderApi";

jest.mock("intl-tel-input/i18n", () => ({}), { virtual: true }); // Constants.js imports it; Jest cannot resolve it
const mockShowMessage = jest.fn();
jest.mock("../Notification", () => ({ useMessageBox: () => ({ showMessage: mockShowMessage }) }));
jest.mock("./customReminderApi", () => ({
  ...jest.requireActual("./customReminderApi"),
  getMyCustomReminderAccess: jest.fn(), getActiveReminderTypes: jest.fn(), getMyOpenCustomReminders: jest.fn(),
  addMyCustomReminders: jest.fn(), updateMyCustomReminder: jest.fn(), deleteMyCustomReminder: jest.fn(),
  searchLeadsAndContacts: jest.fn(), getContactReminderDates: jest.fn(),
}));

const FUTURE = "2099-01-15";
const row = { id: 7, reminderTypeId: 1, reminderTypeName: "Call back", reminderDate: FUTURE, message: "Ring Asha", createdAt: "2026-12-20T23:30:00", leadId: 50, leadName: "Asha", enquiryId: 2017, enquiryCategoryName: "Holiday" };

beforeEach(() => {
  mockShowMessage.mockReset();
  api.getMyCustomReminderAccess.mockResolvedValue({ canManage: true });
  api.getActiveReminderTypes.mockResolvedValue([{ id: 1, name: "Call back" }, { id: 2, name: "Payment" }]);
  api.getMyOpenCustomReminders.mockResolvedValue([row, { ...row, id: 8, leadId: 99, message: "Other lead" }]);
  [api.addMyCustomReminders, api.updateMyCustomReminder, api.deleteMyCustomReminder].forEach((f) => f.mockReset().mockResolvedValue({ success: true }));
});

const openPanel = async (leadId, ref) => {
  render(<LeadReminderButton ref={ref} leadId={leadId} enquiryCategoryId={leadId ? 1 : undefined} enquiryId={leadId ? 2017 : undefined} token="t" />);
  fireEvent.click(await screen.findByRole("button", { name: /^Reminders,/ }));
};
const fill = (message = "Take documents") => {
  fireEvent.change(screen.getByLabelText(/^Type/), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: FUTURE } });
  fireEvent.change(screen.getByLabelText(/^Short message/), { target: { value: message } });
};
const press = (name) => act(async () => { fireEvent.click(screen.getByRole("button", { name })); });

test("hidden without the permission", async () => {
  api.getMyCustomReminderAccess.mockResolvedValue({ canManage: false });
  const { container } = render(<LeadReminderButton leadId={50} token="t" />);
  await waitFor(() => expect(api.getMyCustomReminderAccess).toHaveBeenCalled());
  await act(async () => {});
  expect(container.querySelector(".lr-trigger")).toBeNull();
});

test("saved lead: counts and lists this lead's reminders, and links a new one to it", async () => {
  await openPanel(50);
  expect(screen.getByText("Ring Asha")).toBeTruthy();
  expect(screen.queryByText("Other lead")).toBeNull();
  expect(screen.getByText("Created 20 Dec 2026")).toBeTruthy();
  expect(screen.queryByLabelText(/^Type/)).toBeNull(); // the list alone
  await press("Add reminder");
  fill();
  await press("Save");
  expect(api.addMyCustomReminders).toHaveBeenCalledWith([{ reminderTypeId: 2, reminderDate: FUTURE, message: "Take documents", leadId: 50, enquiryCategoryId: 1, enquiryId: 2017 }], "t");
});

test("asks for every field and refuses a past date", async () => {
  await openPanel(50);
  await press("Add reminder");
  await press("Save");
  expect(screen.getByText("Select the type")).toBeTruthy();
  fill();
  fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "2020-01-01" } });
  await press("Save");
  expect(screen.getByText("Date must be today or later")).toBeTruthy();
  expect(api.addMyCustomReminders).not.toHaveBeenCalled();
});

test("new lead: held until the lead is saved, then sent once with its ID", async () => {
  const ref = createRef();
  await openPanel(0, ref);
  await press("Add reminder");
  fill();
  await press("Save");
  expect(api.addMyCustomReminders).not.toHaveBeenCalled();
  expect(screen.getByText("Not saved yet")).toBeTruthy();
  let problem;
  await act(async () => { problem = await ref.current.saveHeldReminders(123); });
  expect(problem).toBe("");
  expect(api.addMyCustomReminders).toHaveBeenCalledWith([{ reminderTypeId: 2, reminderDate: FUTURE, message: "Take documents", leadId: 123, linkToNewestEnquiry: true }], "t");
  await act(async () => { await ref.current.saveHeldReminders(123); });
  expect(api.addMyCustomReminders).toHaveBeenCalledTimes(1);
});

test("new lead: a failed reminder save is returned, never thrown", async () => {
  const ref = createRef();
  await openPanel(0, ref);
  await press("Add reminder");
  fill();
  await press("Save");
  api.addMyCustomReminders.mockRejectedValue(new Error("No connection."));
  await act(async () => { expect(await ref.current.saveHeldReminders(123)).toBe("No connection."); });
});

test("edit keeps the row and sends the change; delete asks first", async () => {
  await openPanel(50);
  await press("Edit reminder: Ring Asha");
  expect(screen.getByLabelText(/^Short message/).value).toBe("Ring Asha");
  fill("Ring Asha at 5");
  await press("Save");
  expect(api.updateMyCustomReminder).toHaveBeenCalledWith(7, { reminderTypeId: 2, reminderDate: FUTURE, message: "Ring Asha at 5" }, "t");
  await press("Delete reminder: Ring Asha");
  expect(api.deleteMyCustomReminder).not.toHaveBeenCalled();
  await press("Yes");
  expect(api.deleteMyCustomReminder).toHaveBeenCalledWith(7, "t");
});

test("from the sidebar: no button, opens on request with every reminder and saves without a lead", async () => {
  const { container } = render(<LeadReminderButton standalone token="t" />);
  await waitFor(() => expect(api.getMyOpenCustomReminders).toHaveBeenCalled());
  await act(async () => {});
  expect(container.querySelector(".lr-trigger")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => { api.openMyReminders(); });
  expect(screen.getAllByText("Lead: Asha (Holiday)")).toHaveLength(2);
  expect(screen.getByText("Ring Asha")).toBeTruthy();
  expect(screen.getByText("Other lead")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Reminders (2)" })).toBeTruthy();
  await press("Add reminder");
  fill("Pay office rent");
  await press("Save");
  expect(api.addMyCustomReminders).toHaveBeenCalledWith([{ reminderTypeId: 2, reminderDate: FUTURE, message: "Pay office rent", leadId: null }], "t");
});

test("from a sidebar card: that reminder opens for editing", async () => {
  render(<LeadReminderButton standalone token="t" />);
  await waitFor(() => expect(api.getMyOpenCustomReminders).toHaveBeenCalled());
  await act(async () => {});
  await act(async () => { api.openMyReminders(8); });
  expect(screen.getByText("Lead: Asha (Holiday)")).toBeTruthy();
  expect(screen.getByLabelText(/^Short message/).value).toBe("Other lead");
  await press("Save");
  expect(api.updateMyCustomReminder).toHaveBeenCalledWith(8, { reminderTypeId: 1, reminderDate: FUTURE, message: "Other lead" }, "t");
});

test("the eye opens the lead and slides the panel away; none for a general reminder or inside the lead's own form", async () => {
  api.getMyOpenCustomReminders.mockResolvedValue([row, { ...row, id: 9, leadId: null, leadName: null, enquiryId: null, message: "Rent" }]);
  const opened = jest.fn();
  const listen = (e) => opened(e.detail);
  window.addEventListener(api.OPEN_REMINDER_LEAD_EVENT, listen);
  const { unmount } = render(<LeadReminderButton standalone token="t" />);
  await waitFor(() => expect(api.getMyOpenCustomReminders).toHaveBeenCalled());
  await act(async () => {});
  await act(async () => { api.openMyReminders(); });
  expect(screen.getAllByRole("button", { name: /^Open / })).toHaveLength(1);
  await press("Open Lead: Asha (Holiday)");
  expect(opened).toHaveBeenCalledWith(expect.objectContaining({ isCustom: true, customId: 7, leadId: 50, enquiryId: 2017, enquiryCategoryName: "Holiday" }));
  expect(screen.getByRole("dialog").className).toContain("is-closing");
  window.removeEventListener(api.OPEN_REMINDER_LEAD_EVENT, listen);
  unmount();
  await openPanel(50);
  expect(screen.queryByRole("button", { name: /^Open / })).toBeNull();
});

test("one thing at a time: list, then new or edit form, and back; Cancel changes nothing", async () => {
  await openPanel(50);
  expect(screen.getByRole("heading", { name: /^Reminders/ })).toBeTruthy();
  await press("Edit reminder: Ring Asha");
  expect(screen.getByRole("heading", { name: "Edit reminder" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add reminder" })).toBeNull();
  await press("Cancel");
  await press("Add reminder");
  expect(screen.getByRole("heading", { name: "New reminder" })).toBeTruthy();
  expect(screen.getByLabelText(/^Short message/).value).toBe("");
  fill("Brand new");
  await press("Save");
  expect(api.updateMyCustomReminder).not.toHaveBeenCalled();
  expect(api.addMyCustomReminders).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("heading", { name: /^Reminders/ })).toBeTruthy();
  expect(screen.getByText("Reminder saved.")).toBeTruthy();
});

test("only today's reminders are highlighted", async () => {
  api.getMyOpenCustomReminders.mockResolvedValue([row, { ...row, id: 9, reminderDate: api.todayText(), message: "Due now" }]);
  await openPanel(50);
  expect(screen.getByText("Due now").closest("li").className).toBe("is-today");
  expect(screen.getByText("Today")).toBeTruthy();
  expect(screen.getByText("Ring Asha").closest("li").className).toBe("");
});

test("from the sidebar: a contact or one of its leads can be attached; typed text alone is not dropped", async () => {
  api.searchLeadsAndContacts.mockResolvedValue([{ leadId: 50, name: "Asha", mobile: "+91 98", enquiries: [{ categoryId: 1, categoryName: "Holiday", enquiryId: 2017, destination: "Goa", createdAt: "2026-12-20T10:00:00" }] }]);
  render(<LeadReminderButton standalone token="t" />);
  await waitFor(() => expect(api.getMyOpenCustomReminders).toHaveBeenCalled());
  await act(async () => {});
  await act(async () => { api.openMyReminders(); });
  const search = async () => {
    fireEvent.change(screen.getByLabelText(/^Lead or contact/), { target: { value: "Ash" } });
    await screen.findByText("Asha · +91 98");
  };
  await press("Add reminder");
  fill("Send Goa plan");
  await search();
  await press("Save");
  expect(screen.getByText("Pick one from the list, or clear this box")).toBeTruthy();
  expect(api.addMyCustomReminders).not.toHaveBeenCalled();
  await press("Holiday lead · Goa · 20 Dec 2026");
  await press("Save");
  expect(api.addMyCustomReminders).toHaveBeenLastCalledWith([{ reminderTypeId: 2, reminderDate: FUTURE, message: "Send Goa plan", leadId: 50, enquiryCategoryId: 1, enquiryId: 2017 }], "t");
  await press("Add reminder");
  fill("Wish Asha");
  await search();
  await press("Asha · +91 98");
  await press("Save");
  expect(api.addMyCustomReminders).toHaveBeenLastCalledWith([{ reminderTypeId: 2, reminderDate: FUTURE, message: "Wish Asha", leadId: 50 }], "t");
});

test("a click outside slides the panel away and keeps what was typed; X drops it; clicks inside do nothing", async () => {
  render(<button type="button">Elsewhere</button>);
  await openPanel(50);
  const gone = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const reopen = () => press(/^Reminders,/);
  fireEvent.pointerDown(screen.getByText("Ring Asha"));
  expect(screen.getByRole("dialog").className).not.toContain("is-closing");
  fireEvent.pointerDown(screen.getByText("Elsewhere"));
  expect(screen.getByRole("dialog").className).toContain("is-closing");
  await gone();
  await reopen();
  await press("Add reminder");
  fill("Half typed");
  fireEvent.pointerDown(screen.getByText("Elsewhere"));
  await gone();
  await reopen();
  expect(screen.getByLabelText(/^Short message/).value).toBe("Half typed");
  await press("Close reminders");
  await gone();
  await reopen();
  expect(screen.getByRole("heading", { name: /^Reminders/ })).toBeTruthy();
  await press("Delete reminder: Ring Asha");
  fireEvent.pointerDown(screen.getByRole("button", { name: "No" }));
  expect(screen.getByRole("dialog").className).not.toContain("is-closing");
});

test("the OK of the panel's own error message does not close the panel", async () => {
  api.addMyCustomReminders.mockRejectedValue(new Error("No connection."));
  render(<div className="fixed inset-0">No connection. <button type="button">OK</button></div>);
  await openPanel(50);
  await press("Add reminder");
  fill();
  await press("Save");
  fireEvent.pointerDown(screen.getByRole("button", { name: "OK" }));
  expect(screen.getByRole("dialog").className).not.toContain("is-closing");
});

test("a reminder whose date has passed is labelled Overdue, with its date; today's and later ones are not", async () => {
  api.getMyOpenCustomReminders.mockResolvedValue([{ ...row, id: 9, reminderDate: "2020-03-05", message: "Missed" }, { ...row, id: 10, reminderDate: api.todayText(), message: "Due now" }, row]);
  await openPanel(50);
  expect(screen.getAllByText("Overdue")).toHaveLength(1);
  const missed = screen.getByText("Missed").closest("li");
  expect(missed.className).toBe("is-overdue");
  expect(missed.textContent).toContain("05 Mar 2020");
  expect(screen.getByText("Due now").closest("li").className).toBe("is-today");
});

describe("birthday and anniversary", () => {
  const next = api.addDays(api.todayText(), 60);
  const dates = (changes = {}) => [
    { leadId: 50, contactName: "Asha Rao", contactDateField: "BirthDate", savedDate: "1990-03-14", nextDate: next, automaticDaysBefore: [7, 1], ...changes },
    { leadId: 50, contactName: "Asha Rao", contactDateField: "AnniversaryDate", savedDate: null, nextDate: null, automaticDaysBefore: [] },
  ];
  beforeEach(() => {
    api.getActiveReminderTypes.mockResolvedValue([{ id: 1, name: "Call back" }, { id: 20, name: "Birthday", contactDateField: "BirthDate" }, { id: 21, name: "Anniversary", contactDateField: "AnniversaryDate" }]);
    api.getContactReminderDates.mockReset().mockResolvedValue(dates());
    api.searchLeadsAndContacts.mockResolvedValue([{ leadId: 50, name: "Asha Rao", mobile: "+91 98", enquiries: [] }]);
  });
  const chooseType = (id) => act(async () => { fireEvent.change(screen.getByLabelText(/^Type/), { target: { value: String(id) } }); });

  test("from the sidebar: needs a contact, shows the saved date, and saves the chosen day", async () => {
    render(<LeadReminderButton standalone token="t" />);
    await waitFor(() => expect(api.getMyOpenCustomReminders).toHaveBeenCalled());
    await act(async () => {});
    await act(async () => { api.openMyReminders(); });
    await press("Add reminder");
    await chooseType(20);
    expect(screen.queryByLabelText(/^Date/)).toBeNull();
    await press("Save");
    expect(screen.getByText("Select the lead or contact")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Lead or contact/), { target: { value: "Ash" } });
    await screen.findByText("Asha Rao · +91 98");
    await press("Asha Rao · +91 98");
    expect(screen.getByText("Birthday: 14 Mar 1990")).toBeTruthy();
    expect(screen.getByText(/You will already be reminded 7 days before and 1 day before/)).toBeTruthy();
    await press("Save");
    expect(screen.getByText("Select the date")).toBeTruthy();
    expect(api.addMyCustomReminders).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Remind me/), { target: { value: "2" } });
    expect(screen.getByText(`Asha Rao's birthday is in 2 days, on ${api.formatReminderDate(next)}.`)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Your message/), { target: { value: "Order a cake" } });
    await press("Save");
    expect(api.addMyCustomReminders).toHaveBeenCalledWith([{ reminderTypeId: 20, reminderDate: api.addDays(next, -2), message: "Order a cake", leadId: 50 }], "t");
  });

  test("on a day with an automatic reminder: asks first; No saves nothing, Yes saves; own message is optional", async () => {
    await openPanel(50);
    await press("Add reminder");
    await chooseType(20);
    fireEvent.change(screen.getByLabelText(/^Remind me/), { target: { value: "1" } });
    expect(screen.getByText("Tomorrow is Asha Rao's birthday.")).toBeTruthy();
    await press("Save");
    expect(screen.getByText(/An automatic reminder will already come 1 day before/)).toBeTruthy();
    await press("No");
    expect(api.addMyCustomReminders).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Remind me/).value).toBe("1");
    await press("Save");
    await press("Yes");
    expect(api.addMyCustomReminders).toHaveBeenCalledWith([expect.objectContaining({ reminderDate: api.addDays(next, -1), message: "" })], "t");
  });

  test("the fixed line and the own message share the 200 characters", async () => {
    await openPanel(50);
    await press("Add reminder");
    expect(screen.getByLabelText(/^Short message/).maxLength).toBe(200);
    await chooseType(20);
    fireEvent.change(screen.getByLabelText(/^Remind me/), { target: { value: "0" } });
    const own = 200 - "Today is Asha Rao's birthday. ".length;
    expect(screen.getByLabelText(/^Your message/).maxLength).toBe(own);
    fireEvent.change(screen.getByLabelText(/^Your message/), { target: { value: "x".repeat(own + 1) } });
    await press("Save");
    expect(screen.getByText(`Shorten the message to ${own} characters`)).toBeTruthy();
    expect(api.addMyCustomReminders).not.toHaveBeenCalled();
  });

  test("the line of a saved reminder follows today's date", () => {
    const line = (days) => api.reminderLine({ contactDateField: "AnniversaryDate", leadName: "Asha", contactEventDate: api.addDays(api.todayText(), days) });
    expect(line(0)).toBe("Today is Asha's wedding anniversary.");
    expect(line(1)).toBe("Tomorrow is Asha's wedding anniversary.");
    expect(line(-2)).toMatch(/^Asha's wedding anniversary was on /);
    expect(api.reminderLine({ message: "Call" })).toBe("");
  });

  test("no date saved: shows - and cannot be saved", async () => {
    await openPanel(50);
    await press("Add reminder");
    await chooseType(21);
    expect(screen.getByText("Anniversary: -")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Your message/), { target: { value: "Wish them" } });
    await press("Save");
    expect(api.addMyCustomReminders).not.toHaveBeenCalled();
  });

  test("a typed message is kept when the type changes; a custom date up to the day itself can be chosen", async () => {
    await openPanel(50);
    await press("Add reminder");
    fireEvent.change(screen.getByLabelText(/^Short message/), { target: { value: "Send cake" } });
    await chooseType(20);
    expect(screen.getByLabelText(/^Your message/).value).toBe("Send cake");
    fireEvent.change(screen.getByLabelText(/^Remind me/), { target: { value: "own" } });
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: api.addDays(next, 1) } });
    await press("Save");
    expect(screen.getByText(`Choose a date up to ${api.formatReminderDate(next)}`)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: api.addDays(next, -20) } });
    expect(screen.getByLabelText(/^Date/).value).toBe(api.addDays(next, -20));
    await press("Save");
    expect(api.addMyCustomReminders).toHaveBeenCalledWith([expect.objectContaining({ reminderDate: api.addDays(next, -20), message: "Send cake", leadId: 50 })], "t");
  });

  test("editing shows the chosen day again", async () => {
    api.getMyOpenCustomReminders.mockResolvedValue([{ ...row, reminderTypeId: 20, reminderTypeName: "Birthday", reminderDate: api.addDays(next, -7), message: "Wish Asha" }]);
    await openPanel(50);
    await press("Edit reminder: Wish Asha");
    await waitFor(() => expect(screen.getByLabelText(/^Remind me/).value).toBe("7"));
    expect(screen.getByLabelText(/^Your message/).value).toBe("Wish Asha");
  });

  test("a lead that is not saved yet does not offer these types", async () => {
    await openPanel(0);
    await press("Add reminder");
    expect(screen.queryByRole("option", { name: "Birthday" })).toBeNull();
    expect(screen.getByRole("option", { name: "Call back" })).toBeTruthy();
  });
});
