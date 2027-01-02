// Release V9 · Operations quote requests: whose turn it is, the dashboard views, assigning and the settings
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import OperationDashboard from "../Dashboard/OperationDashboard/OperationDashbord";
import { distributionWarning, nextTurns } from "./operationsQuoteRules";
import OperationsQuotePage from "./OperationsQuotePage";
import * as api from "../api/operationsQuoteApi";

jest.mock("intl-tel-input/i18n", () => ({}), { virtual: true });
const mockShowMessage = jest.fn();
jest.mock("../Notification", () => ({ useMessageBox: () => ({ showMessage: mockShowMessage }) }));
let mockPermissions = {};
jest.mock("../SessionContext", () => ({ useGetSessionUser: () => ({ user: { token: "t", permissions: mockPermissions } }) }));
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn(), useParams: () => ({ id: "5" }) }), { virtual: true });
jest.mock("axios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../QuoteRequests/QuoteTextEditor", () => ({ __esModule: true, default: ({ onChange }) => <textarea aria-label="Message text" onChange={(e) => onChange(e.target.value)} /> }));
jest.mock("../api/operationsQuoteApi");

const people = (...ratios) => ratios.map((ratio, i) => ({ userId: "abc"[i], name: "ABC"[i], ratio, isAvailable: true, requiresApproval: false, currentWeight: 0 }));
const settings = (shareMode, members, lastUserId = null) => ({ verticleId: 11, managerId: "m", keepTeams: false, canShareBetweenManagers: false, teams: [{ userId: "m", name: "Manager M" }], withoutManager: [], shareMode, lastUserId, members });
const managers = (...sizes) => ({ ...settings("TeamSize", people(...sizes.map(() => 1)).map((m, i) => ({ ...m, teamSize: sizes[i] }))), managerId: "", canShareBetweenManagers: true, teams: [{ userId: "a", name: "A" }, { userId: "b", name: "B" }] });
const turns = (s, count, saved = s) => nextTurns(s, saved, count).map((m) => m.name).join("");
const quote = { id: 5, ftNumber: "FT122026001", guestName: "Mr. Rahul Sharma", destination: "Goa", requestedBy: "Priya Patil", receivedOn: "2026-12-26T11:40:00", lastMessageOn: "2026-12-26T11:40:00", isRevised: false, status: "Requested", assignedTo: null, assignedToName: null };
const page = (items, isManager) => ({ canAssign: isManager, canManageDistribution: isManager, items, total: items.length, page: 1, pageSize: 25, statusCounts: { Requested: items.length }, unassigned: items.filter((q) => !q.assignedTo).length, workload: [{ userId: "a", name: "Asha", open: 0, total: 0, isAvailable: true }] });
const category = (verticalName = "FIT Domestic") => ({ verticalId: 11, verticalName, roleName: "Any role" });
const show = (isManager, verticalName) => {
  mockPermissions = isManager ? { "Operations.FIT Domestic.QuoteRequests.ViewTeam": true } : { "Operations.FIT International.QuoteRequests.ViewAll": true };
  api.getOperationsQuotes.mockResolvedValue(page([quote], isManager));
  render(<OperationDashboard category={category(verticalName)} />);
};

const request = { id: 9, messageType: "Request", isRevision: false, text: null, sentByName: "Priya Patil", sentOn: quote.receivedOn, deliveryStatus: "Sent", approvalStatus: null, canResend: false, files: [] };
const quotation = { ...request, id: 10, messageType: "Quotation", text: "Please see", sentByName: "Asha", files: [{ id: 3, fileName: "Kerala.pdf", sizeBytes: 2048 }] };
const detail = (change) => ({ id: 5, ftNumber: "FT122026001", guestName: "Mr. Rahul Sharma", tripType: "Domestic", assignedTo: null, canBeGivenTo: [], teams: [], teamId: null, canReply: true, status: "InProgress", adults: 2, children: 0, infants: 0, rooms: 1, canReview: false, needsApproval: false, messages: [request], assignments: [], ...change });
const openAs = async (isManager) => {
  show(isManager);
  fireEvent.click(await screen.findByText("FT122026001"));
};

beforeEach(() => {
  jest.resetAllMocks();
  api.getDistribution.mockResolvedValue(settings("Equal", people(1, 1, 1), "a"));
});

// The same cases as OperationsQuoteTests.cs on the server
test("turns follow the server's rules", () => {
  expect(turns(settings("Equal", people(1, 1, 1)), 7)).toBe("ABCABCA");
  const onLeave = people(1, 1, 1);
  onLeave[1].isAvailable = false;
  expect(turns(settings("Equal", onLeave, "B"), 3)).toBe("CAC");
  expect(turns(settings("Ratio", people(3, 2, 1)), 12)).toBe("ABACBAABACBA");
  expect(turns(settings("Ratio", people(2, 0, 1)), 6)).toBe("ACAACA");
  expect(turns(settings("Manual", people(1, 1)), 3)).toBe("");
  expect(turns(settings("Equal", []), 3)).toBe("");
});

test("saved balances are used until the ratios change", () => {
  const saved = settings("Ratio", people(1, 1).map((m, i) => ({ ...m, currentWeight: i ? 1 : -1 })));
  expect(turns(saved, 3)).toBe("BAB");
  expect(turns({ ...saved, members: saved.members.map((m) => ({ ...m, ratio: 2 })) }, 3, saved)).toBe("ABA");
});

test("a whole team on leave is allowed, with a warning", () => {
  const nobody = people(1).map((m) => ({ ...m, isAvailable: false }));
  expect(distributionWarning(settings("Equal", nobody))).toMatch(/team is skipped/);
  expect(distributionWarning(settings("Ratio", people(0)))).not.toBe("");
  expect(distributionWarning(settings("Manual", nobody))).toBe("");
  expect(distributionWarning(managers(0, 0))).toMatch(/No team can get/);
});

test("between the managers: by team size, and leave", () => {
  expect(turns(managers(4, 2), 6)).toBe("ABAABA");
  expect(turns(managers(4, 0, 2), 3)).toBe("ACA"); // nobody at work in team B
  const away = managers(1, 1);
  away.members[0].isAvailable = false;
  expect(turns(away, 2)).toBe("BB");
  expect(turns({ ...away, keepTeams: true }, 2)).toBe("AB");
});

test("a head sets how the managers share, then opens one team", async () => {
  api.getDistribution.mockImplementation(async (v, managerId) => (managerId ? { ...settings("Equal", people(1, 1)), managerId, canShareBetweenManagers: true, teams: managers(1, 1).teams } : { ...managers(2, 1), withoutManager: ["Executive X"] }));
  api.saveDistribution.mockResolvedValue({});
  show(true);
  fireEvent.click(await screen.findByText("Distribution settings"));
  expect(await screen.findByText("2 available")).toBeTruthy();
  expect(screen.getByText(/no automatic requests: Executive X/)).toBeTruthy();
  expect(screen.queryByText("Manager approval required")).toBeNull();
  fireEvent.change(screen.getByLabelText("Settings for"), { target: { value: "b" } });
  expect(await screen.findByText("Manager approval required")).toBeTruthy();
  expect(screen.queryByText("By team size")).toBeNull();
  fireEvent.change(screen.getByLabelText("Settings for"), { target: { value: "" } });
  await screen.findByText("2 available");
  fireEvent.click(screen.getByLabelText("A gets requests"));
  fireEvent.change(screen.getByLabelText("A is back on"), { target: { value: "2099-01-05" } });
  fireEvent.click(screen.getByLabelText("Keep a team working while its manager is on leave"));
  expect(screen.getByLabelText(/Settings for/).disabled).toBe(true);
  fireEvent.click(screen.getByText("Save settings"));
  await waitFor(() => expect(api.saveDistribution).toHaveBeenCalled());
  const sent = api.saveDistribution.mock.calls[0][0];
  expect([sent.managerId, sent.keepTeams, sent.members[0].isAvailable, sent.members[0].backOn]).toEqual(["", true, false, "2099-01-05"]);
});

test("a head chooses one team, and gives a request to a team", async () => {
  mockPermissions = { "Operations.FIT Domestic.QuoteRequests.ViewAll": true };
  const teams = managers(1, 1).teams;
  api.getOperationsQuotes.mockResolvedValue({ ...page([{ ...quote, teamName: "A" }], true), teams });
  api.assignQuote.mockResolvedValue({ message: "ok" });
  api.openQuote.mockResolvedValue(detail({ teams, teamId: "a", canBeGivenTo: [{ userId: "x", name: "Asha", teamId: "a" }, { userId: "a", name: "A", teamId: null }], assignments: [{ fromName: "Asha", toName: null, byName: "Head", teamName: "B", on: quote.receivedOn }] }));
  render(<OperationDashboard category={category()} />);
  expect(await screen.findByText("Goa · by Priya Patil · unassigned · team of A")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Team"), { target: { value: "b" } });
  await waitFor(() => expect(api.getOperationsQuotes.mock.calls.at(-1)[2].team).toBe("b"));
  fireEvent.click(await screen.findByText("FT122026001"));
  const given = await screen.findByLabelText("Given to");
  expect(given.value).toBe("team:a");
  expect(screen.getByText(/Moved from Asha to the team of B by Head/)).toBeTruthy();
  fireEvent.change(given, { target: { value: "team:b" } });
  await waitFor(() => expect(api.assignQuote).toHaveBeenCalledWith(5, { teamManagerId: "b" }, "t"));
});

test("permission ViewTeam: the team view is first, and a request can be given to somebody", async () => {
  api.assignQuote.mockResolvedValue({ message: "FT122026001 given to Asha." });
  api.openQuote.mockResolvedValue(detail({ status: "Requested", canBeGivenTo: [{ userId: "a", name: "Asha" }] }));
  await openAs(true);
  expect(api.getOperationsQuotes.mock.calls[0][0]).toBe(true);
  expect(screen.getByText("Goa · by Priya Patil · unassigned")).toBeTruthy();
  fireEvent.change(await screen.findByLabelText("Given to"), { target: { value: "a" } });
  await waitFor(() => expect(mockShowMessage).toHaveBeenCalledWith("FT122026001 given to Asha.", "INFO"));
  expect(api.assignQuote).toHaveBeenCalledWith(5, { userId: "a" }, "t");
  await waitFor(() => expect(api.getOperationsQuotes).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByText("My Dashboard"));
  await screen.findByText("My quote requests, FIT Domestic");
  expect(api.getOperationsQuotes.mock.calls.at(-1)[0]).toBe(false);
});

test("without permissions: only the own list; opening a new request makes it In progress", async () => {
  api.openQuote.mockResolvedValue(detail({ destination: "Goa", travelDate: "2027-01-15", flexibleDays: 1, children: 1 }));
  api.getRequestCopy.mockResolvedValue({ subject: "FT122026001", sentByName: "Priya Patil", sentOn: quote.receivedOn, htmlBody: "<p>copy</p>" });
  show(false); // ViewAll is only for the other vertical
  const row = (await screen.findByText("FT122026001")).closest("li");
  ["Team Dashboard", "Distribution settings", "Distribute unassigned"].forEach((text) => expect(screen.queryByText(text)).toBeNull());
  expect(within(row).getByText("New")).toBeTruthy();
  fireEvent.click(screen.getByText("FT122026001"));
  expect(await screen.findByText("2 adults, 1 child")).toBeTruthy();
  expect(screen.getByText("15 Jan 2027 (± 1 day)")).toBeTruthy();
  expect(within(row).getByText("In progress")).toBeTruthy();
  expect(screen.queryByLabelText("Given to")).toBeNull();
  fireEvent.click(screen.getByText("View full request"));
  expect((await screen.findByTitle("Email sent")).getAttribute("sandbox")).toBe("");
  expect(screen.queryByText(/^To:/)).toBeNull();
});

test("settings: by ratio with approval for one person is saved", async () => {
  api.saveDistribution.mockResolvedValue({});
  show(true);
  fireEvent.click(await screen.findByText("Distribution settings"));
  const save = await screen.findByText("Save settings");
  await screen.findByText("1. B"); // A had the last turn
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByText("By ratio"));
  fireEvent.change(screen.getByLabelText("Ratio for A"), { target: { value: "3" } });
  fireEvent.click(screen.getByLabelText("Approve quotations of B"));
  fireEvent.click(screen.getByLabelText("C gets requests"));
  fireEvent.click(save);
  await waitFor(() => expect(api.saveDistribution).toHaveBeenCalled());
  const sent = api.saveDistribution.mock.calls[0][0];
  expect(sent.shareMode).toBe("Ratio");
  expect(sent.members.map((m) => [m.ratio, m.isAvailable, m.requiresApproval])).toEqual([[3, true, false], [1, true, true], [1, false, false]]);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("GIT is not available yet", () => {
  show(true, "GIT Domestic");
  expect(screen.getByText(/GIT Domestic are not available yet/)).toBeTruthy();
  expect(api.getOperationsQuotes).not.toHaveBeenCalled();
});

test("a quotation needs a message and an allowed file, and keeps both when it fails", async () => {
  api.openQuote.mockResolvedValue(detail());
  api.sendQuoteReply.mockRejectedValueOnce(new Error("Server busy")).mockResolvedValue({ sent: true, message: "Quotation sent to Priya." });
  await openAs(false);
  fireEvent.click(await screen.findByRole("button", { name: "Quotation" }));
  const text = await screen.findByLabelText("Message text");
  const send = screen.getByText("Send quotation");
  fireEvent.click(send);
  expect(screen.getByRole("alert").textContent).toBe("Write a message first.");
  fireEvent.change(text, { target: { value: "<p>Please see</p>" } });
  fireEvent.click(send);
  expect(screen.getByRole("alert").textContent).toBe("Attach the quotation first.");
  fireEvent.change(screen.getByLabelText("Attach files"), { target: { files: [new File(["x"], "a.exe")] } });
  expect(screen.getByRole("alert").textContent).toMatch(/only PDF/);
  const file = new File(["x"], "Kerala.pdf");
  fireEvent.change(screen.getByLabelText("Attach files"), { target: { files: [file] } });
  expect(screen.queryByText("Needs an answer from sales")).toBeNull();
  fireEvent.click(send);
  expect(await screen.findByText("Server busy")).toBeTruthy();
  expect(text.value).toBe("<p>Please see</p>");
  fireEvent.click(send);
  await waitFor(() => expect(mockShowMessage).toHaveBeenCalledWith("Quotation sent to Priya.", "INFO"));
  expect(api.sendQuoteReply).toHaveBeenLastCalledWith(5, "Quotation", "<p>Please see</p>", [file], "t");
  expect(screen.queryByLabelText("Message text")).toBeNull();
  expect(api.openQuote).toHaveBeenCalledTimes(2);
});

test("a message needs no file, with or without an answer; a waiting quotation blocks both but a plain message", async () => {
  api.openQuote.mockResolvedValue(detail({ needsApproval: true }));
  api.sendQuoteReply.mockResolvedValue({ sent: true, message: "ok" });
  await openAs(false);
  const write = async (needsAnswer) => {
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
    fireEvent.change(await screen.findByLabelText("Message text"), { target: { value: "<p>Veg?</p>" } });
    if (needsAnswer) fireEvent.click(screen.getByLabelText("Needs an answer from sales"));
    fireEvent.click(screen.getByText("Send message"));
    await waitFor(() => expect(screen.queryByText("Send message")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Message" }).disabled).toBe(false));
  };
  await write(false);
  expect(api.sendQuoteReply).toHaveBeenLastCalledWith(5, "Reply", "<p>Veg?</p>", [], "t");
  fireEvent.click(screen.getByRole("button", { name: "Quotation" }));
  expect(screen.getByText("Send for approval")).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  api.openQuote.mockResolvedValue(detail({ status: "PendingApproval", messages: [request, { ...quotation, approvalStatus: "Pending" }] }));
  await write(true);
  expect(api.sendQuoteReply).toHaveBeenLastCalledWith(5, "Question", "<p>Veg?</p>", [], "t");
  expect(await screen.findByText(/waiting for approval. Sales does not/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Quotation" })).toBeNull();
  expect(screen.queryByText("Approve and send to sales")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Message" }));
  expect(screen.queryByLabelText("Needs an answer from sales")).toBeNull();
});

test("a notification or email opens one request on its own page", async () => {
  api.openQuote.mockResolvedValue(detail({ canReply: false }));
  render(<OperationsQuotePage />);
  expect(await screen.findByRole("region", { name: "Conversation FT122026001" })).toBeTruthy();
  expect(api.openQuote).toHaveBeenCalledWith(5, "t");
  expect(screen.queryByRole("button", { name: "Message" })).toBeNull();
});

test("approval: returns a quotation only with a note, opens its file and approves", async () => {
  api.openQuote.mockResolvedValue(detail({ status: "PendingApproval", canReview: true, messages: [request, { ...quotation, approvalStatus: "Pending" }] }));
  api.reviewQuotation.mockResolvedValue({ sent: true, message: "done" });
  await openAs(true);
  fireEvent.click((await screen.findAllByTitle("Download Kerala.pdf"))[0]);
  await waitFor(() => expect(api.downloadOperationsQuoteFile).toHaveBeenCalledWith(quotation.files[0], "t"));
  fireEvent.click(screen.getByText("Return for correction"));
  expect(screen.getByText("Return it").disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("What must be corrected?"), { target: { value: "Wrong hotel" } });
  fireEvent.click(screen.getByText("Return it"));
  await waitFor(() => expect(api.reviewQuotation).toHaveBeenCalledWith(10, false, "Wrong hotel", "t"));
  fireEvent.click(await screen.findByText("Cancel"));
  fireEvent.click(screen.getByText("Approve and send to sales"));
  await waitFor(() => expect(api.reviewQuotation).toHaveBeenLastCalledWith(10, true, "", "t"));
});
