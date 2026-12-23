// Release V8 (2026-12-23): the whole screen saves and reads the addresses as an array
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as api from "../api/phoneBookApi";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import PhoneBookRevamp from "./PhoneBookRevamp";

jest.mock("intl-tel-input/i18n", () => ({ bg: {} }), { virtual: true }); // ES module that jest cannot load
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

test("a new address is sent in the array, and the next save sends its saved id", async () => {
  const panel = await openContact();
  fireEvent.click(within(panel).getByRole("button", { name: "＋ Add address" }));
  const dialog = screen.getByRole("dialog", { name: "Add address" });
  fireEvent.click(within(dialog).getByRole("radio", { name: "Work" }));
  fireEvent.change(within(dialog).getByLabelText("City *", { selector: "input" }), { target: { value: "Mumbai" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add address" }));

  const first = await save(1);
  expect(first.map((a) => [a.id, a.addressTypeId, a.city, a.isPrimary])).toEqual([[5, 1, "Pune", true], [null, 2, "Mumbai", false]]);
  await waitFor(() => expect(api.savePhoneBookEmergencyContacts).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(useMessageBox().showMessage).toHaveBeenCalledTimes(1));
  const second = await save(2);
  expect(second.map((a) => [a.id, a.addressTypeId])).toEqual([[5, 1], [6, 2]]);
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
