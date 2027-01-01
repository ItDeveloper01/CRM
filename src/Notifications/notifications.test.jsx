// Release V9 · Live notifications: the connection, the bell with its popup, and pages opened after the login
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import Navbar from "../Navbar";
import SignalRService from "../SignalRService";
import { rememberOpenedPage, takeRememberedPage } from "./afterLogin";
import { clearNotifications, quoteRoute, setOpenQuote } from "./notificationStore";

jest.mock("intl-tel-input/i18n", () => ({}), { virtual: true });
jest.mock("axios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock("../SessionContext", () => ({ useGetSessionUser: () => ({ user: { token: "new" }, logout: jest.fn(), setUser: jest.fn() }) }));
jest.mock("../UpdateLeadsModal", () => ({ __esModule: true, default: ({ isOpen }) => (isOpen ? <div>Lead form</div> : null) }));
const mockConnections = [];
let mockFailures = 0;
jest.mock("@microsoft/signalr", () => ({
  HttpTransportType: { WebSockets: 1, LongPolling: 4 },
  LogLevel: { Warning: 3 },
  HubConnectionBuilder: class {
    withUrl(url, options) { this.options = options; return this; }
    withAutomaticReconnect() { return this; }
    configureLogging() { return this; }
    build() {
      const connection = {
        options: this.options, handlers: {},
        on(event, handler) { (this.handlers[event] ||= []).push(handler); },
        off(event, handler) { this.handlers[event] = (this.handlers[event] || []).filter((h) => h !== handler); },
        onreconnected(handler) { this.reconnected = handler; },
        start: async () => { if (mockFailures-- > 0) throw new Error("offline"); },
        stop: jest.fn(async () => {}),
        send(event, message) { (this.handlers[event] || []).forEach((h) => h(message)); },
      };
      mockConnections.push(connection);
      return connection;
    }
  },
}));

const note = (id, more) => ({ notificationId: id, title: "Asha sent a quotation", message: "FT122026001, Mr. Rahul", notificationType: "QuoteRequest", relatedEntityType: "SalesQuote:9", leadID: 4, isRead: false, ...more });
const live = () => mockConnections.at(-1);

beforeEach(async () => {
  mockFailures = 0;
  await SignalRService.stop();
  mockNavigate.mockReset();
  axios.get.mockReset().mockResolvedValue({ data: [] });
  axios.post.mockReset().mockResolvedValue({ data: {} });
  setOpenQuote("");
  act(() => clearNotifications());
  sessionStorage.clear();
  sessionStorage.setItem("loggedInUser", JSON.stringify({ token: "old", user: { userId: "priya", userObj: { firstName: "Priya" } } }));
});

test("where a notification leads", () => {
  expect(quoteRoute(note(1))).toBe("/MyQuoteRequests?lead=9");
  expect(quoteRoute(note(1, { relatedEntityType: "OperationsQuote:5" }))).toBe("/OperationsQuote/5");
  [null, "Lead", "SalesQuote:x"].forEach((relatedEntityType) => expect(quoteRoute(note(1, { relatedEntityType }))).toBeNull());
});

test("handlers work whether added before or after connecting, and move to a new connection", async () => {
  const early = jest.fn(); const late = jest.fn();
  SignalRService.safeOn("X", early);
  await SignalRService.start(() => "a");
  SignalRService.safeOn("X", late);
  SignalRService.safeOn("X", late);
  live().send("X", 1);
  const first = live();
  await SignalRService.start(() => "b");
  expect(first.stop).toHaveBeenCalled();
  expect(live().options.accessTokenFactory()).toBe("b");
  live().send("X", 2);
  expect([early.mock.calls.length, late.mock.calls.length]).toEqual([2, 2]);
  SignalRService.safeOff("X", early);
  SignalRService.safeOff("X", late);
  live().send("X", 3);
  expect(late).toHaveBeenCalledTimes(2);
});

test("a failed connection is tried again, but not after the user logged out", async () => {
  jest.useFakeTimers();
  try {
    const connected = jest.fn();
    const stopListening = SignalRService.onConnected(connected);
    mockFailures = 1;
    await SignalRService.start(() => "a");
    expect(connected).not.toHaveBeenCalled();
    jest.advanceTimersByTime(30000);
    await SignalRService.tail;
    expect(connected).toHaveBeenCalledTimes(1);
    mockFailures = 1;
    await SignalRService.start(() => "a");
    await SignalRService.stop();
    jest.advanceTimersByTime(60000);
    await SignalRService.tail;
    expect(connected).toHaveBeenCalledTimes(1);
    stopListening();
  } finally {
    jest.useRealTimers();
  }
});

test("the bell counts at once, a popup opens the conversation, and the current login is used", async () => {
  await SignalRService.start(() => "a");
  render(<Navbar />);
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith(expect.any(String), { params: { userId: "priya" }, headers: { Authorization: "Bearer new" } }));
  act(() => live().send("ReceiveNotification", note(7)));
  act(() => live().send("ReceiveNotification", note(7))); // twice: counted once
  expect(screen.getByLabelText("Notifications, 1 unread")).toBeTruthy();
  fireEvent.click(screen.getByText("Asha sent a quotation"));
  expect(mockNavigate).toHaveBeenCalledWith("/MyQuoteRequests?lead=9");
  expect(screen.queryByText("Asha sent a quotation")).toBeNull();
  expect(screen.getByLabelText("Notifications, 0 unread")).toBeTruthy();
  expect(screen.queryByText("Lead form")).toBeNull();
});

test("no popup for the conversation on the screen; what was missed is loaded after reconnecting", async () => {
  await SignalRService.start(() => "a");
  render(<Navbar />);
  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(1));
  setOpenQuote("sales", 9);
  act(() => live().send("ReceiveNotification", note(8)));
  expect(screen.queryByText("Asha sent a quotation")).toBeNull();
  axios.get.mockResolvedValue({ data: [note(9), note(8)] });
  await act(async () => { live().reconnected(); });
  expect(screen.getByLabelText("Notifications, 2 unread")).toBeTruthy();
});

test("other notifications still open the lead", async () => {
  axios.get.mockResolvedValue({ data: [note(3, { relatedEntityType: null, notificationType: "Other", title: "Lead update" })] });
  axios.post.mockResolvedValue({ data: { leadID: 4, categoryStatus: 1 } });
  render(<Navbar />);
  fireEvent.click(await screen.findByLabelText("Notifications, 1 unread"));
  fireEvent.click(screen.getByText("Lead update"));
  expect(await screen.findByText("Lead form")).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("only a quote link opened without a login is remembered, and only once", () => {
  const open = (path) => { window.history.pushState({}, "", path); rememberOpenedPage(); return takeRememberedPage(); };
  sessionStorage.removeItem("auth");
  expect(open("/MyQuoteRequests?lead=9")).toBe("/MyQuoteRequests?lead=9");
  expect(takeRememberedPage()).toBeNull();
  expect(open("/OperationsQuote/5")).toBe("/OperationsQuote/5");
  expect(open("/users")).toBeNull();
  sessionStorage.setItem("auth", "{}");
  expect(open("/OperationsQuote/5")).toBeNull();
  window.history.pushState({}, "", "/");
});
