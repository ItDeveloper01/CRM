// Release V8 (2026-12-23): the whole screen saves and reads the addresses as an array
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as api from "../api/phoneBookApi";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import PhoneBookRevamp from "./PhoneBookRevamp";

jest.mock("intl-tel-input/i18n", () => ({ bg: {} }), { virtual: true }); // ES module that jest cannot load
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

const CACHE_KEY = "phonebook_contacts_v1:tester";
const session = { user: { token: "t", user: { userId: "tester" } } };
const home = {
  id: 5, addressTypeId: 1, addressTypeCode: "HOME", addressTypeName: "Home", addressName: null, plotNo: null, lane: null,
  landmark: null, area: "Baner", city: "Pune", state: null, pinCode: null, country: "India", isPrimary: true, displayOrder: 1,
};
const work = { ...home, id: 6, addressTypeId: 2, addressTypeCode: "WORK", addressTypeName: "Work", area: null, city: "Mumbai", isPrimary: false, displayOrder: 2 };
const rows = [{ typeCode: "PRIMARY", typeName: "Primary", phone: "9822012345", countryCode: "+91", email: null, isWhatsApp: false, isPrimary: true }];
const lead = {
  leadId: 11, title: "Mr", firstName: "Asha", lastName: "Patil", gender: "Female", homeBranchId: 1, phone: "9822012345",
  countryCode: "+91", city: "Pune", area: "Baner", addresses: [home], companyDetails: [], enquiryCounts: [],
};

beforeEach(() => {
  localStorage.clear();
  window.IntersectionObserver = class { observe() {} disconnect() {} };
  useGetSessionUser.mockReturnValue(session);
  useMessageBox.mockReturnValue({ showMessage: jest.fn(), messageBox: {}, closeMessage: jest.fn() });
  Object.values(api).forEach((fn) => typeof fn === "function" && fn.mockResolvedValue([]));
  api.getMyPhoneBookAccess.mockResolvedValue({ userId: "tester", canViewAll: true, canViewTeam: false, canEditPrimaryNumber: true, teamMembers: [] });
  api.getPhoneBookFilterOptions.mockResolvedValue({ cities: [], countryCodes: [] });
  api.getCustomerEnquirySummary.mockResolvedValue(null);
  api.getPhoneBookBranches.mockResolvedValue([{ id: 1, branch: "Pune" }]);
  api.getPhoneBookCountries.mockResolvedValue([{ id: 1, countryName: "India", countryCode: "IN", mobileCode: "+91" }]);
  api.getPhoneBookContactGrid.mockResolvedValue(rows);
  api.getPhoneBookContacts.mockResolvedValue({ items: [lead], totalCount: 1, page: 1, pageSize: 100 });
  api.getPhoneBookAddressTypes.mockResolvedValue([
    { addressTypeId: 1, code: "HOME", name: "Home", displayOrder: 1 },
    { addressTypeId: 2, code: "WORK", name: "Work", displayOrder: 2 },
    { addressTypeId: 3, code: "OFFICE", name: "Office", displayOrder: 3 },
    { addressTypeId: 4, code: "OTHER", name: "Other", displayOrder: 4 },
  ]);
  api.savePhoneBookContactGrid.mockResolvedValue({ rows, addresses: [home, work] });
});

const openContact = async () => {
  render(<PhoneBookRevamp />);
  fireEvent.click((await screen.findAllByText(/Patil, Asha/))[0]);
  const panel = await screen.findByRole("complementary", { name: "Addresses" });
  await within(panel).findByText("Home");
  await waitFor(() => expect(api.getPhoneBookContactGrid).toHaveBeenCalled());
  return panel;
};
const save = async (times) => {
  fireEvent.click(screen.getByRole("button", { name: /^(save|update)/i }));
  await waitFor(() => expect(api.savePhoneBookContactGrid).toHaveBeenCalledTimes(times));
  return api.savePhoneBookContactGrid.mock.calls[times - 1][1].addresses;
};

// a small stand-in for the database: the list returns what was saved last
const useFakeDatabase = () => {
  let stored = [home];
  let nextId = 20;
  const names = { 1: "Home", 2: "Work", 3: "Office", 4: "Other" };
  api.saveCustomerAddresses.mockImplementation(async (leadId, list) => {
    stored = list.map((a, i) => ({ ...a, id: a.id ?? (nextId += 1), addressTypeName: names[a.addressTypeId], displayOrder: i + 1 }));
    return stored;
  });
  api.getPhoneBookContacts.mockImplementation(async () => ({ items: [{ ...lead, addresses: stored }], totalCount: 1, page: 1, pageSize: 100 }));
};

test("Work and Office filled in the popup are saved at once and are there after leaving the page and coming back", async () => {
  useFakeDatabase();
  const panel = await openContact();
  fireEvent.click(within(panel).getByRole("button", { name: "＋ Add address" }));
  const dialog = screen.getByRole("dialog");
  [["Work", "Mumbai"], ["Office", "Nashik"]].forEach(([type, city]) => {
    fireEvent.click(within(dialog).getByRole("radio", { name: type }));
    fireEvent.change(within(dialog).getByLabelText("City *", { selector: "input" }), { target: { value: city } });
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save 2 addresses" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(api.savePhoneBookContactGrid).not.toHaveBeenCalled(); // no need for the contact's Save button
  expect(api.saveCustomerAddresses).toHaveBeenCalledTimes(1);
  expect(api.saveCustomerAddresses.mock.calls[0][0]).toBe(11);
  expect(api.saveCustomerAddresses.mock.calls[0][1].map((a) => [a.id, a.addressTypeId, a.city]))
    .toEqual([[5, 1, "Pune"], [null, 2, "Mumbai"], [null, 3, "Nashik"]]);

  cleanup(); // to the dashboard ...
  const again = await openContact(); // ... and back
  ["Home", "Work", "Office"].forEach((name) => expect(within(again).getByText(name)).toBeInTheDocument());

  // the contact's own Save sends the saved ids, so nothing is added twice
  const sent = await save(1);
  expect(sent.map((a) => a.id)).toEqual([5, 21, 22]);
});

const removeAddress = (panel, name) => {
  const card = within(panel).getAllByRole("listitem").find((li) => within(li).queryByText(name));
  fireEvent.click(within(card).getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" }).at(-1));
};

test("a removed address leaves the CRM only with the contact's Save, not when another address is added", async () => {
  useFakeDatabase();
  const panel = await openContact();
  removeAddress(panel, "Home");
  expect(within(panel).getByRole("status")).toHaveTextContent("Home will be removed when you click Update Contact.");
  expect(api.saveCustomerAddresses).not.toHaveBeenCalled();

  // adding Work saves at once: Home is still sent, as the primary it is in the CRM
  fireEvent.click(within(panel).getByRole("button", { name: "＋ Add address" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("radio", { name: "Work" }));
  fireEvent.change(within(dialog).getByLabelText("City *", { selector: "input" }), { target: { value: "Mumbai" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add address" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(api.saveCustomerAddresses.mock.calls[0][1].map((a) => [a.id, a.city, a.isPrimary]))
    .toEqual([[5, "Pune", true], [null, "Mumbai", false]]);
  expect(within(panel).getByRole("status")).toHaveTextContent("Home will be removed"); // still marked
  expect(within(panel).getAllByRole("listitem")).toHaveLength(1);

  const sent = await save(1);
  expect(sent.map((a) => [a.id, a.city, a.isPrimary])).toEqual([[21, "Mumbai", true]]);
  await waitFor(() => expect(within(panel).queryByRole("status")).not.toBeInTheDocument());
});

test("Undo before saving: the contact is saved with the address as it was", async () => {
  const panel = await openContact();
  removeAddress(panel, "Home");
  fireEvent.click(within(panel).getByRole("button", { name: "Undo removing Home" }));
  const sent = await save(1);
  expect(sent.map((a) => [a.id, a.city, a.isPrimary])).toEqual([[5, "Pune", true]]);
});

test("when the addresses cannot be saved the popup stays open with what was typed", async () => {
  api.saveCustomerAddresses.mockRejectedValue(new Error("Address 2 (Work): PIN code must be 6 digits."));
  const panel = await openContact();
  fireEvent.click(within(panel).getByRole("button", { name: "＋ Add address" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("City *", { selector: "input" }), { target: { value: "Mumbai" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add address" }));
  await waitFor(() => expect(useMessageBox().showMessage).toHaveBeenCalledWith("Address 2 (Work): PIN code must be 6 digits.", expect.anything()));
  expect(within(screen.getByRole("dialog")).getByLabelText("City *", { selector: "input" }).value).toBe("Mumbai");
  expect(within(panel).queryByText("Work")).not.toBeInTheDocument();
});

test("an address typed in this browser before Release V8 is shown, saved to the CRM and then dropped from the browser", async () => {
  localStorage.setItem(CACHE_KEY, JSON.stringify([{
    id: "11",
    addresses: [
      { id: "address_1", addressType: "Home", city: "Pune", area: "Baner", isPrimary: true },
      { id: "address_2", addressType: "Work", city: "Mumbai", isPrimary: false },
    ],
  }]));
  const panel = await openContact();
  expect(within(panel).getByText("Work")).toBeInTheDocument();
  expect(localStorage.getItem(CACHE_KEY)).toContain("address_2"); // still kept until it is saved
  const sent = await save(1);
  expect(sent.map((a) => [a.id, a.addressTypeId, a.city])).toEqual([[5, 1, "Pune"], [null, 2, "Mumbai"]]);
  await waitFor(() => expect(localStorage.getItem(CACHE_KEY)).not.toContain("address_2"));
});
