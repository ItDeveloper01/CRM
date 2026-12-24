// Release V8 (2026-12-24): leaving the page with an unsaved new contact asks first (real router)
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Link, Route, Routes, useNavigate } from "react-router-dom";
import * as api from "../api/phoneBookApi";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import PhoneBookRevamp from "./PhoneBookRevamp";

jest.mock("intl-tel-input/i18n", () => ({ bg: {} }), { virtual: true });
// the installed router (v7) has no entry that this jest version can find; this is the same real router
jest.mock("react-router-dom", () => {
  const util = require("util");
  global.TextEncoder = global.TextEncoder || util.TextEncoder;
  global.TextDecoder = global.TextDecoder || util.TextDecoder;
  return require("../../node_modules/react-router/dist/development/index.js");
}, { virtual: true });
jest.mock("../api/phoneBookApi");
jest.mock("../SessionContext", () => ({ useGetSessionUser: jest.fn() }));
jest.mock("../Notification", () => ({ useMessageBox: jest.fn() }));
jest.mock("../PhoneBookPrototype/PhoneBookExtraTabs", () => ({ __esModule: true, default: () => null, EXTRA_TAB_DEFINITIONS: [] }));
jest.mock("./components/EnquiriesTab", () => ({ __esModule: true, default: () => null }));

const session = { user: { token: "t", user: { userId: "tester" } } };
const lead = {
  leadId: 11, title: "Mr", firstName: "Asha", lastName: "Patil", gender: "Female", homeBranchId: 1, phone: "9822012345",
  countryCode: "+91", city: "Pune", area: "Baner", addresses: [], companyDetails: [], enquiryCounts: [],
};

beforeEach(() => {
  localStorage.clear();
  window.IntersectionObserver = class { observe() {} disconnect() {} };
  useGetSessionUser.mockReturnValue(session);
  useMessageBox.mockReturnValue({ showMessage: jest.fn() });
  Object.values(api).forEach((fn) => typeof fn === "function" && fn.mockResolvedValue([]));
  api.getMyPhoneBookAccess.mockResolvedValue({ userId: "tester", canViewAll: true, canViewTeam: false, canEditPrimaryNumber: true, teamMembers: [] });
  api.getPhoneBookFilterOptions.mockResolvedValue({ cities: [], countryCodes: [] });
  api.getCustomerEnquirySummary.mockResolvedValue(null);
  api.getPhoneBookContacts.mockResolvedValue({ items: [lead], totalCount: 1, page: 1, pageSize: 100 });
  api.getPhoneBookAddressTypes.mockResolvedValue([
    { addressTypeId: 1, code: "HOME", name: "Home", displayOrder: 1 },
    { addressTypeId: 4, code: "OTHER", name: "Other", displayOrder: 4 },
  ]);
});

const Menu = () => {
  const navigate = useNavigate();
  return (
    <nav>
      <Link to="/dashboard">Menu dashboard</Link>
      <Link to="/PhoneBook">Menu phone book</Link>
      <button type="button" onClick={() => navigate("/ProfileDisplay")}>Menu profile</button>
      <button type="button" onClick={() => navigate("/login")}>Log out</button>
    </nav>
  );
};
// dashboard -> Phone Book, so Back goes to the dashboard
const openPhoneBook = async () => {
  window.history.pushState({ idx: 0 }, "", "/dashboard");
  render(
    <BrowserRouter>
      <Menu />
      <Routes>
        <Route path="/PhoneBook" element={<PhoneBookRevamp />} />
        <Route path="*" element={<p>Other page</p>} />
      </Routes>
    </BrowserRouter>,
  );
  fireEvent.click(screen.getByText("Menu phone book"));
  await screen.findAllByText(/Patil, Asha/);
};
const startNewContact = async () => {
  await openPhoneBook();
  fireEvent.click(screen.getByRole("button", { name: /Add contact/ }));
  await screen.findByRole("heading", { name: "Add contact" });
};
const cityBox = () => screen.getByRole("dialog").querySelector("input:not([type=radio])");
const typeAddress = () => {
  fireEvent.click(screen.getByRole("button", { name: "＋ Add address" }));
  fireEvent.change(cityBox(), { target: { value: "B-302" } });
};
const question = () => screen.queryByText(/You have unsaved changes/);
const stay = () => fireEvent.click(screen.getByRole("button", { name: "Stay" }));
const leave = () => fireEvent.click(screen.getByRole("button", { name: "Leave without saving" }));
const refreshIsHeld = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

test("menu click: asks, Stay keeps what was typed, Leave goes to the page", async () => {
  await startNewContact();
  typeAddress();
  fireEvent.click(screen.getByText("Menu dashboard"));
  expect(question()).toBeInTheDocument();
  expect(window.location.pathname).toBe("/PhoneBook");
  stay();
  expect(question()).not.toBeInTheDocument();
  expect(cityBox().value).toBe("B-302");

  fireEvent.click(screen.getByText("Menu profile"));
  leave();
  expect(await screen.findByText("Other page")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/ProfileDisplay");
  expect(refreshIsHeld()).toBe(false);
  fireEvent.click(screen.getByText("Menu dashboard")); // the menu works normally again
  expect(window.location.pathname).toBe("/dashboard");
});

test("browser Back: the page stays and asks; Leave goes back", async () => {
  await startNewContact();
  typeAddress();
  act(() => window.history.back());
  await waitFor(() => expect(question()).toBeInTheDocument());
  await waitFor(() => expect(window.location.pathname).toBe("/PhoneBook"));
  stay();
  expect(cityBox().value).toBe("B-302");

  act(() => window.history.back()); // asks every time
  await waitFor(() => expect(question()).toBeInTheDocument());
  await waitFor(() => expect(window.location.pathname).toBe("/PhoneBook"));
  leave();
  expect(await screen.findByText("Other page")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/dashboard");
});

test("refresh or closing the tab is held only while something is unsaved", async () => {
  await startNewContact();
  expect(refreshIsHeld()).toBe(false);
  typeAddress();
  expect(refreshIsHeld()).toBe(true);
  fireEvent.click(screen.getAllByRole("button", { name: "Cancel" }).at(-1));
});

test("opening another contact asks too", async () => {
  await startNewContact();
  typeAddress();
  fireEvent.click(screen.getAllByText(/Patil, Asha/)[0]);
  expect(question()).toBeInTheDocument();
  stay();
  expect(screen.getByRole("heading", { name: "Add contact" })).toBeInTheDocument();
  fireEvent.click(screen.getAllByText(/Patil, Asha/)[0]);
  leave();
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Add contact" })).not.toBeInTheDocument());
  expect(refreshIsHeld()).toBe(false);
});

test("an address removed but not saved: leaving asks, after Undo it does not", async () => {
  api.getPhoneBookContacts.mockResolvedValue({
    items: [{ ...lead, addresses: [{ id: 5, addressTypeId: 1, addressTypeName: "Home", city: "Pune", country: "India", isPrimary: true, displayOrder: 1 }] }],
    totalCount: 1, page: 1, pageSize: 100,
  });
  await openPhoneBook();
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" }).at(-1));
  fireEvent.click(screen.getByText("Menu dashboard"));
  expect(question()).toHaveTextContent("The changes to");
  stay();
  fireEvent.click(screen.getByRole("button", { name: "Undo removing Home" }));
  fireEvent.click(screen.getByText("Menu dashboard"));
  expect(question()).not.toBeInTheDocument();
  expect(window.location.pathname).toBe("/dashboard");
});

const other = { ...lead, leadId: 12, firstName: "Ravi", lastName: "Joshi" };
const bar = () => screen.queryByText("Unsaved changes");
const firstName = () => screen.getByDisplayValue(/^Asha/);
const openAsha = async () => {
  api.getPhoneBookContacts.mockImplementation(async ({ search } = {}) => {
    const items = search ? [other] : [lead, other];
    return { items, totalCount: items.length, page: 1, pageSize: 100 };
  });
  await openPhoneBook();
  await screen.findByDisplayValue("Asha");
  await waitFor(() => expect(api.getPhoneBookEmergencyContacts).toHaveBeenCalled());
  await act(async () => {});
  expect(bar()).not.toBeInTheDocument();
};

test("existing contact: a change shows the bar; another contact asks; changing it back is no change", async () => {
  await openAsha();
  expect(screen.getByRole("button", { name: "Update Contact" })).toBeInTheDocument();
  fireEvent.change(firstName(), { target: { value: "Asha2" } });
  expect(bar()).toBeInTheDocument();
  expect(refreshIsHeld()).toBe(true);
  fireEvent.click(screen.getAllByText(/Patil, Asha/)[0]); // the open contact itself: nothing happens
  expect(question()).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/Joshi, Ravi/));
  expect(question()).toHaveTextContent("The changes to");
  stay();
  expect(firstName().value).toBe("Asha2");

  fireEvent.change(firstName(), { target: { value: "Asha" } });
  expect(bar()).not.toBeInTheDocument();
  fireEvent.change(firstName(), { target: { value: "Asha2" } });
  fireEvent.click(screen.getByText(/Joshi, Ravi/));
  leave();
  expect(await screen.findByDisplayValue("Ravi")).toBeInTheDocument();
  expect(bar()).not.toBeInTheDocument();
});

test("a search that hides the open contact keeps its unsaved changes, and it can still be saved", async () => {
  const rows = [{ typeCode: "PRIMARY", typeName: "Primary", phone: "9822012345", countryCode: "+91", email: null, isWhatsApp: false, isPrimary: true }];
  api.getPhoneBookContactGrid.mockResolvedValue(rows);
  api.savePhoneBookContactGrid.mockResolvedValue({ rows, addresses: [] });
  await openAsha();
  fireEvent.change(firstName(), { target: { value: "Asha2" } });
  fireEvent.change(screen.getByLabelText("Search contacts"), { target: { value: "Ravi" } });
  await waitFor(() => expect(screen.queryByText(/Patil, Asha/)).not.toBeInTheDocument());
  await screen.findByText(/Joshi, Ravi/);
  expect(firstName().value).toBe("Asha2");
  expect(bar()).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Update Contact" }));
  await waitFor(() => expect(api.savePhoneBookContactGrid).toHaveBeenCalledTimes(1));
  expect(String(api.savePhoneBookContactGrid.mock.calls[0][0])).toBe("11"); // Asha, not the one in the list
  expect(JSON.stringify(api.savePhoneBookContactGrid.mock.calls[0][1])).toContain("Asha2");
});

test("after Update Contact or Cancel nothing is unsaved", async () => {
  const rows = [{ typeCode: "PRIMARY", typeName: "Primary", phone: "9822012345", countryCode: "+91", email: null, isWhatsApp: false, isPrimary: true }];
  api.getPhoneBookContactGrid.mockResolvedValue(rows);
  api.savePhoneBookContactGrid.mockResolvedValue({ rows, addresses: [] });
  await openAsha();
  fireEvent.change(firstName(), { target: { value: "Asha2" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(firstName().value).toBe("Asha");
  expect(bar()).not.toBeInTheDocument();

  fireEvent.change(firstName(), { target: { value: "Asha2" } });
  fireEvent.click(screen.getByRole("button", { name: "Update Contact" }));
  await waitFor(() => expect(api.savePhoneBookContactGrid).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(bar()).not.toBeInTheDocument());
  fireEvent.click(screen.getByText(/Joshi, Ravi/));
  expect(question()).not.toBeInTheDocument();
});

test("does not ask when nothing was typed, for an existing contact, or on log out", async () => {
  await startNewContact();
  fireEvent.click(screen.getAllByText(/Patil, Asha/)[0]);
  expect(question()).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Add contact/ }));
  typeAddress();
  fireEvent.click(screen.getByText("Log out"));
  expect(question()).not.toBeInTheDocument();
  expect(window.location.pathname).toBe("/login");
});
