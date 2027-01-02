// Release V9 · FIT quote requests: rules, the lead form part and My quote requests
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import LeadQuoteRequest from "./LeadQuoteRequest";
import MyQuoteRequests from "./MyQuoteRequests";
import FTNumberSettings from "./FTNumberSettings";
import { canRequestQuote, changeNoteError, ftNumberExample, ftPrefixError, leadSavedMessage, textPreview } from "./quoteRequestRules";
import { isEmptyText, quoteFilesError } from "./quoteFileRules";
import { addNotification, clearNotifications } from "../Notifications/notificationStore";
import * as api from "../api/quoteRequestApi";
import axios from "axios";

jest.mock("intl-tel-input/i18n", () => ({}), { virtual: true }); // Constants.js imports it; Jest cannot resolve it
const mockShowMessage = jest.fn();
jest.mock("../Notification", () => ({ useMessageBox: () => ({ showMessage: mockShowMessage }) }));
jest.mock("../SessionContext", () => ({ useGetSessionUser: () => ({ user: { token: "t" } }) }));
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => {
    const { useState } = require("react");
    const [params, setParams] = useState(new URLSearchParams(global.mockSearch));
    const set = require("react").useCallback((next) => setParams(new URLSearchParams(next)), []);
    return [params, set];
  },
}), { virtual: true });
jest.mock("axios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } })); // an ES module, which Jest cannot read
// The real text box (Jodit) does not work in jsdom
jest.mock("./QuoteTextEditor", () => ({ __esModule: true, default: ({ onChange, onFiles, placeholder }) => (
  <textarea aria-label="Message text" placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onDrop={(e) => onFiles(e.dataTransfer.files)} />
) }));
jest.mock("../UpdateLeadsModal", () => ({ __esModule: true, default: ({ lead, mode, startWithQuoteRequest, returnTo, onClose, onSaveSuccess }) => (
  <div role="dialog" aria-label="Lead form">
    {[lead.leadID, mode, String(startWithQuoteRequest), returnTo].join(" ")}
    <button onClick={onSaveSuccess}>Save lead</button><button onClick={onClose}>Close lead</button>
  </div>
) }));
jest.mock("../api/quoteRequestApi");

const sent = { id: 1, messageType: "Request", files: [], isRevision: false, changeNote: null, deliveryStatus: "Sent", sentByName: "Priya Patil", sentOn: "2026-12-26T11:40:00", canResend: false };
const failed = { ...sent, id: 2, isRevision: true, changeNote: "One more room", deliveryStatus: "Failed", canResend: true };
const lead = (messages) => ({ holidayLeadId: 9, ftNumber: "FT122026001", sentCount: messages.filter((m) => m.deliveryStatus === "Sent").length, canViewEmails: true, messages });

beforeEach(() => {
  jest.resetAllMocks();
  clearNotifications();
  global.mockSearch = "";
  axios.post.mockResolvedValue({ data: {} });
  api.getMyQuoteTeam.mockResolvedValue([]);
  api.getQuoteEmail.mockResolvedValue({ id: 1, subject: "FT122026001 | FIT Domestic Quote Request | Mr. Rahul", to: "ops@x.test", cc: "me@x.test", sentByName: "Priya Patil", sentOn: sent.sentOn, deliveryStatus: "Sent", htmlBody: "<p>copy</p>" });
});

test.each([
  ["Holiday", "FIT", "Domestic", true], ["Holiday", "FIT", "International", true],
  ["Holiday", "GIT", "Domestic", false], ["Holiday", "FIT", "", false], ["Visa", "FIT", "Domestic", false],
])("quote available: %s %s %s = %s", (name, leadType, tripType, expected) => {
  expect(canRequestQuote(name, { leadType, tripType }, true)).toBe(expected);
});

test("a note is needed only for a revised request", () => {
  expect(changeNoteError(true, 0, "")).toBe("");
  expect(changeNoteError(false, 2, "")).toBe("");
  expect(changeNoteError(true, 1, "  ")).not.toBe("");
  expect(changeNoteError(true, 1, "New dates")).toBe("");
});

const form = (props) => render(<LeadQuoteRequest tripType="Domestic" token="t" isRequested={false} onRequestedChange={() => {}} note="" onNoteChange={() => {}} {...props} />);

test("new lead: plain request, nothing loaded", () => {
  form({ holidayLeadId: null });
  expect(api.getLeadQuoteRequests).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Request quote for FIT Domestic")).toBeTruthy();
});

test("already requested: says so, asks what changed, opens the exact copy in a sandbox", async () => {
  api.getLeadQuoteRequests.mockResolvedValue(lead([sent]));
  const onSentCountChange = jest.fn();
  form({ holidayLeadId: 9, isRequested: true, noteError: "Write what changed", onSentCountChange });
  expect(await screen.findByText(/Quote already requested on .* by Priya Patil/)).toBeTruthy();
  expect(onSentCountChange).toHaveBeenLastCalledWith(1);
  expect(screen.getByLabelText("Request a revised quote").checked).toBe(true);
  expect(screen.getByLabelText(/What changed/)).toBeTruthy();
  expect(screen.getByText("Write what changed")).toBeTruthy();
  fireEvent.click(screen.getByText("View conversation (1)"));
  fireEvent.click(screen.getByRole("button", { name: /View email/ }));
  const frame = await screen.findByTitle("Email sent");
  expect(frame.getAttribute("sandbox")).toBe("");
  expect(frame.getAttribute("srcdoc")).toBe("<p>copy</p>");
});

test("only a failed email: not shown as requested, can be resent", async () => {
  api.getLeadQuoteRequests.mockResolvedValue(lead([failed]));
  api.resendQuoteEmail.mockResolvedValue({ sent: true, message: "Sent to Operations." });
  form({ holidayLeadId: 9 });
  expect(await screen.findByText(/could not be sent/)).toBeTruthy();
  expect(screen.queryByText(/already requested/)).toBeNull();
  fireEvent.click(screen.getByText("View conversation (1)"));
  fireEvent.click(screen.getByRole("button", { name: /Resend/ }));
  await waitFor(() => expect(mockShowMessage).toHaveBeenCalledWith("Sent to Operations.", "INFO"));
  expect(api.getLeadQuoteRequests).toHaveBeenCalledTimes(2);
});

test("view mode has no tick", async () => {
  api.getLeadQuoteRequests.mockResolvedValue(lead([sent]));
  form({ holidayLeadId: 9, isViewMode: true });
  await screen.findByText(/already requested/);
  expect(screen.queryByRole("checkbox")).toBeNull();
});

test("My quote requests: lists, filters from page 1 and opens the requests of a lead", async () => {
  api.getMyQuoteRequests.mockResolvedValue({ items: [{ holidayLeadId: 9, ftNumber: "FT122026001", guestName: "Mr. Rahul Sharma", tripType: "Domestic", destination: "Goa", lastRequestedOn: sent.sentOn, sentCount: 1, lastMessageOn: sent.sentOn, status: "Failed" }], total: 60, page: 1, pageSize: 25 });
  api.getLeadQuoteRequests.mockResolvedValue(lead([failed, sent]));
  render(<MyQuoteRequests />);
  expect(await screen.findByText("Mr. Rahul Sharma")).toBeTruthy();
  expect(screen.getByText(/Choose a request/)).toBeTruthy();
  expect(screen.getByText("Page 1 of 3")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(api.getMyQuoteRequests.mock.calls.at(-1)[0].page).toBe(2));
  fireEvent.change(screen.getByLabelText("Type"), { target: { value: "International" } });
  await waitFor(() => expect(api.getMyQuoteRequests.mock.calls.at(-1)[0]).toMatchObject({ tripType: "International", page: 1 }));
  fireEvent.click(await screen.findByRole("button", { name: /FT122026001/ }));
  expect(await screen.findByText("What changed: One more room")).toBeTruthy();
});

const settings = [{ tripType: "Domestic", prefix: "FT", serialDigits: 3 }, { tripType: "International", prefix: "FTInternational", serialDigits: 3 }];

test("FT number example and prefix rules", () => {
  expect(ftNumberExample(settings[1], new Date(2026, 0, 5))).toBe("FTInternational012026001");
  expect([" FT ", "FT-I/N"].map(ftPrefixError)).toEqual(["", ""]);
  ["", "FT 1", "FT1", "F".repeat(21)].forEach((prefix) => expect(ftPrefixError(prefix)).not.toBe(""));
});

test("FT number settings: edits, blocks a wrong prefix and saves", async () => {
  api.getFTNumberSettings.mockResolvedValue(settings);
  api.saveFTNumberSettings.mockImplementation(async (rows) => rows);
  render(<FTNumberSettings />);
  const prefix = await screen.findByLabelText("International prefix");
  const save = screen.getByRole("button", { name: "Save FT number settings" });
  expect(save.disabled).toBe(true);
  fireEvent.change(prefix, { target: { value: "FT2" } });
  expect(screen.getByText(/Use 1 to 20 letters/)).toBeTruthy();
  expect(save.disabled).toBe(true);
  fireEvent.change(prefix, { target: { value: "FTI " } });
  fireEvent.change(screen.getByLabelText("International serial digits"), { target: { value: "4" } });
  expect(screen.getByText(/^FTI\d{6}0001$/)).toBeTruthy();
  fireEvent.click(save);
  await waitFor(() => expect(api.saveFTNumberSettings).toHaveBeenCalledWith([settings[0], { tripType: "International", prefix: "FTI", serialDigits: 4 }], "t"));
  await waitFor(() => expect(save.disabled).toBe(true));
});

test("FT number settings: says why they are not shown", async () => {
  api.getFTNumberSettings.mockRejectedValue(new Error("You do not have access to the FT number settings."));
  render(<FTNumberSettings />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/do not have access/);
  expect(screen.queryByRole("button")).toBeNull();
});

test("the message after saving says what happened to the mail", () => {
  expect(leadSavedMessage("Lead updated", null)).toBe("Lead updated.");
  expect(leadSavedMessage("Lead updated", { sent: true, message: "Sent to Operations." })).toBe("Lead updated and mail sent.\nSent to Operations.");
  expect(leadSavedMessage("Lead updated", { sent: false, message: "Delivery failed." })).toBe("Lead updated, but mail failed.\nDelivery failed.");
});

test("ticking the box reports the change", () => {
  const onRequestedChange = jest.fn();
  form({ holidayLeadId: null, onRequestedChange });
  fireEvent.click(screen.getByLabelText("Request quote for FIT Domestic"));
  expect(onRequestedChange).toHaveBeenCalledWith(true);
});

// Release V9 · replies and the team
const reply = (id, messageType, more) => ({ ...sent, id, messageType, text: messageType, sentByName: "Asha", ...more });
const row = { holidayLeadId: 9, ftNumber: "FT122026001", guestName: "Mr. Rahul Sharma", tripType: "Domestic", destination: "Goa", requestedBy: "Priya Patil", lastRequestedOn: sent.sentOn, sentCount: 1, lastMessageOn: sent.sentOn, status: "QuestionSent" };

const file = { id: 3, fileName: "Kerala.pdf", sizeBytes: 2048 };
const conversation = (messages, more) => ({ ...lead(messages), quoteRequestId: 5, status: "InProgress", canMessage: true, guestName: "Mr. Rahul Sharma", tripType: "Domestic", destination: "Goa", travelDate: "2027-01-15", assignedToName: "Asha", ...more });
const openConversation = async (data) => {
  global.mockSearch = "lead=9";
  api.getMyQuoteRequests.mockResolvedValue({ items: [row], total: 1, page: 1, pageSize: 25 });
  api.getLeadQuoteRequests.mockResolvedValue(data);
  render(<MyQuoteRequests />);
  return screen.findByRole("region", { name: "Conversation FT122026001" });
};

test("lead form: a question is answered with a file; the file of a quotation is downloaded", async () => {
  api.getLeadQuoteRequests.mockResolvedValue(conversation([reply(3, "Question"), reply(2, "Quotation", { files: [file] }), sent], { status: "QuestionSent" }));
  api.sendSalesMessage.mockResolvedValue({ sent: false, message: "Saved, email not sent." });
  form({ holidayLeadId: 9 });
  expect(await screen.findByText(/Operations needs an answer/)).toBeTruthy();
  expect(screen.getByText(/Quote already requested on .* by Priya Patil/)).toBeTruthy(); // not the reply
  fireEvent.click(screen.getByText("View conversation (3)"));
  fireEvent.click(screen.getAllByTitle("Download Kerala.pdf")[0]);
  await waitFor(() => expect(api.downloadSalesQuoteFile).toHaveBeenCalledWith(file, "t"));
  fireEvent.click(screen.getByRole("button", { name: "Message" }));
  const menu = new File(["x"], "menu.pdf");
  fireEvent.change(await screen.findByLabelText("Message text"), { target: { value: "<p>Veg</p>" } });
  fireEvent.change(screen.getByLabelText("Attach files"), { target: { files: [menu] } });
  fireEvent.click(screen.getByText("Send message"));
  await waitFor(() => expect(mockShowMessage).toHaveBeenCalledWith("Saved, email not sent.", "WARNING"));
  expect(api.sendSalesMessage).toHaveBeenCalledWith(9, "<p>Veg</p>", [menu], "t");
  expect(screen.queryByLabelText("Message text")).toBeNull();
});

test("a link opens the conversation: oldest first, older ones folded, formatting safe, quotation files on top", async () => {
  const rich = '<p>Rate is <strong>final</strong><img src=x onerror="alert(1)"></p><script>alert(2)</script>';
  const panel = await openConversation(conversation([reply(4, "Reply", { text: rich }), reply(3, "Quotation", { files: [file] }), reply(2, "Answer", { text: "Old plain text" }), sent]));
  expect(screen.getByText("Asha", { selector: "dd" })).toBeTruthy();
  const items = [...screen.getByRole("list", { name: "Conversation" }).children].map((li) => li.querySelector("button"));
  expect(items.map((b) => b.getAttribute("aria-expanded"))).toEqual(["false", "false", "true", "true"]);
  expect(items[0].textContent).toMatch(/Quote request/);
  fireEvent.click(items[1]);
  expect(items[1].getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("region", { name: "Quotation files" }).textContent).toMatch(/Kerala.pdf/);
  expect(screen.getByText("final").tagName).toBe("STRONG");
  expect(panel.querySelector("img, script")).toBeNull();
});

test("a message that was not saved keeps the text; an empty one is not sent", async () => {
  await openConversation(conversation([sent]));
  fireEvent.click(screen.getByRole("button", { name: "Message" }));
  const text = await screen.findByLabelText("Message text");
  fireEvent.change(text, { target: { value: "<p><br></p>" } });
  fireEvent.click(screen.getByText("Send message"));
  expect(screen.getByRole("alert").textContent).toBe("Write a message first.");
  api.sendSalesMessage.mockRejectedValue(new Error("Server busy"));
  fireEvent.change(text, { target: { value: "<p>Hi</p>" } });
  fireEvent.click(screen.getByText("Send message"));
  expect(await screen.findByText("Server busy")).toBeTruthy();
  expect(screen.getByLabelText("Message text").value).toBe("<p>Hi</p>");
});

test("the lead opens over the page and a revised quote starts with the tick on", async () => {
  await openConversation(conversation([sent]));
  axios.post.mockResolvedValue({ data: { leadID: 77, categoryStatus: 1 } });
  fireEvent.click(screen.getByText("Open lead"));
  expect((await screen.findByRole("dialog")).textContent).toMatch("77 edit false /MyQuoteRequests?lead=9");
  expect(axios.post.mock.calls.at(-1)[1]).toMatchObject({ vertical: "HOLIDAY", entityId: 9 });
  fireEvent.click(screen.getByText("Close lead"));
  expect(screen.getByRole("region", { name: "Conversation FT122026001" })).toBeTruthy();
  fireEvent.click(screen.getByText("Request revised quote"));
  expect((await screen.findByRole("dialog")).textContent).toMatch("77 edit true");
  const loaded = api.getLeadQuoteRequests.mock.calls.length;
  fireEvent.click(screen.getByText("Save lead"));
  await waitFor(() => expect(api.getLeadQuoteRequests.mock.calls.length).toBeGreaterThan(loaded));
  fireEvent.click(screen.getByText("Close lead"));
  axios.post.mockResolvedValue({ data: { leadID: 77, categoryStatus: 2 } }); // closed
  fireEvent.click(screen.getByText("Request revised quote"));
  await waitFor(() => expect(mockShowMessage).toHaveBeenCalledWith(expect.stringMatching(/lead is closed/), "WARNING"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a reply that arrives live reloads the open conversation and is read; another one is marked Unread", async () => {
  const news = (notificationId, id) => ({ notificationId, isRead: false, relatedEntityType: `SalesQuote:${id}`, title: "Asha sent a message" });
  await openConversation(conversation([sent]));
  const lists = api.getMyQuoteRequests.mock.calls.length;
  api.getLeadQuoteRequests.mockResolvedValue(conversation([reply(2, "Reply", { text: "<p>Hotel is ready</p>" }), sent]));
  act(() => { addNotification(news(50, 9)); });
  expect(await screen.findByText("Hotel is ready")).toBeTruthy();
  expect(api.getMyQuoteRequests.mock.calls.length).toBeGreaterThan(lists);
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/MarkAsRead$/), null, expect.objectContaining({ params: { notificationId: 50 } })));
  expect(screen.queryByText("Unread")).toBeNull();
  api.getMyQuoteRequests.mockResolvedValue({ items: [{ ...row, holidayLeadId: 10, ftNumber: "FT122026002" }, row], total: 2, page: 1, pageSize: 25 });
  act(() => { addNotification(news(51, 10)); });
  expect(await screen.findByText("Unread")).toBeTruthy();
});

test("text helpers", () => {
  expect(["", "<p><br></p>", "<p>&nbsp;</p>"].map(isEmptyText)).toEqual([true, true, true]);
  expect(isEmptyText("<ul><li>a</li></ul>")).toBe(false);
  expect(textPreview("<p>A &amp; B</p><p>C</p>")).toBe("A & B C");
  expect(textPreview("plain\ntext")).toBe("plain text");
});

test("the team tab is only for people with a team, and can be limited to one person", async () => {
  api.getMyQuoteRequests.mockResolvedValue({ items: [row], total: 1, page: 1, pageSize: 25 });
  const { unmount } = render(<MyQuoteRequests />);
  await screen.findByText("Mr. Rahul Sharma");
  expect(screen.queryByText("My team's quotations")).toBeNull();
  unmount();
  api.getMyQuoteTeam.mockResolvedValue([{ userId: "priya", name: "Priya Patil" }]);
  render(<MyQuoteRequests />);
  fireEvent.click(await screen.findByText("My team's quotations"));
  expect(await screen.findByText(/Goa · Priya Patil/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Team member"), { target: { value: "priya" } });
  await waitFor(() => expect(api.getMyQuoteRequests.mock.calls.at(-1)[0]).toMatchObject({ isTeam: true, requestedBy: "priya", page: 1 }));
  fireEvent.click(screen.getByText("My quotations"));
  await waitFor(() => expect(api.getMyQuoteRequests.mock.calls.at(-1)[0]).toMatchObject({ isTeam: false, requestedBy: "" }));
});

test("files: size and type limits", () => {
  const f = (name, mb) => ({ name, size: mb * 1024 * 1024 });
  expect(quoteFilesError([f("A.PDF", 9), f("b.jpg", 9)])).toBe("");
  [[f("a.zip", 1)], [f("a.pdf", 0)], [f("a.pdf", 11)], [f("a.pdf", 10), f("b.pdf", 9)], Array(11).fill(f("a.pdf", 1))].forEach((files) => expect(quoteFilesError(files)).not.toBe(""));
});

// ---------- The feature switched on or off ----------

test("switched off: only FIT Domestic can be requested", () => {
  const can = (tripType, isOn) => canRequestQuote("Holiday", { leadType: "FIT", tripType }, isOn);
  expect([can("Domestic", false), can("International", false), can("International", true)]).toEqual([true, false, true]);
});
