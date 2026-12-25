// V8 2026-12-17: VIP / VVIP filter and the address list sent to / read from the API
import {
  anniversaryToSave, buildAddressesPayload, hasUnsavedAddressDetails, mapAddressesFromApi, matchesCategoryFilter, mergeBrowserAddresses,
} from "./phoneBookV8";

test("the anniversary is saved only for a married contact, and never lost while the list is not loaded", () => {
  const statuses = [{ id: 1, maritalStatusName: "Single" }, { id: 2, maritalStatusName: "Married" }, { id: 3, maritalStatusName: "Unmarried" }];
  const form = (maritalStatus) => ({ maritalStatus, anniversaryDate: "2015-03-01" });
  expect([2, "2", 1, 3, ""].map((id) => anniversaryToSave(statuses, form(id)))).toEqual(["2015-03-01", "2015-03-01", "", "", ""]);
  expect(anniversaryToSave([], form(2))).toBe("2015-03-01");
});

const types = [
  { addressTypeId: 1, code: "HOME", name: "Home" },
  { addressTypeId: 2, code: "WORK", name: "Work" },
  { addressTypeId: 3, code: "OFFICE", name: "Office" },
  { addressTypeId: 4, code: "OTHER", name: "Other" },
];


describe("VIP / VVIP filter", () => {
  test.each([
    ["All", "General", true],
    ["VIP", "VIP", true],
    ["VIP", "V.I.P", true],
    ["VIP", "VVIP", false],
    ["VVIP", "VVIP", true],
    ["VVIP", "VIP", false],
    ["VIP_VVIP", "VIP", true],
    ["VIP_VVIP", "vvip", true],
    ["VIP_VVIP", "General", false],
    ["VIP", "", false],
  ])("filter %s, category %s -> %s", (filter, name, expected) => {
    expect(matchesCategoryFilter(filter, name)).toBe(expected);
  });
});

describe("addresses in the DTO", () => {
  test("sends every filled address as an array; screen ids are new (null), API ids are numbers", () => {
    const none = { plotNo: null, lane: null, landmark: null, area: null, state: null, pinCode: null, country: "India", isPrimary: false };
    const payload = buildAddressesPayload({
      addresses: [
        { id: "address_1734", addressTypeId: 1, addressType: "Home", plotNo: " 12 ", city: "Pune", pinCode: "411038", isPrimary: true },
        { id: "57", addressTypeId: 4, addressName: "Farm house", lane: "FC Road", city: "Pune", country: "" },
        { id: "address_old1", addressType: "office", city: "Pune" },
        { id: "address_old2", addressType: "Dragon House", city: "Pune" },
        { id: "address_x", addressTypeId: 1, addressType: "Home" },
      ],
    }, types);
    expect(payload).toEqual([
      { ...none, id: null, addressTypeId: 1, addressName: null, plotNo: "12", city: "Pune", pinCode: "411038", isPrimary: true },
      { ...none, id: 57, addressTypeId: 4, addressName: "Farm house", lane: "FC Road", city: "Pune" },
      { ...none, id: null, addressTypeId: 3, addressName: null, city: "Pune" },
      { ...none, id: null, addressTypeId: 4, addressName: "Dragon House", city: "Pune" },
    ]);
  });

  test("addresses from the API become address cards", () => {
    expect(mapAddressesFromApi([
      { id: 57, addressTypeId: 3, addressTypeCode: "OFFICE", addressTypeName: "Office", addressName: null, city: "Pune", isPrimary: true, country: "India", displayOrder: 1 },
      { id: 58, addressTypeId: 4, addressTypeName: "Other", addressName: "Farm house", city: "Pune" },
    ])).toEqual([
      { id: "57", addressTypeId: 3, addressName: "", addressType: "Office", plotNo: "", lane: "", landmark: "", area: "", city: "Pune", state: "", pinCode: "", country: "India", isPrimary: true },
      expect.objectContaining({ id: "58", addressName: "Farm house", addressType: "Farm house", isPrimary: false }),
    ]);
  });
});

describe("addresses typed in this browser before Release V8", () => {
  const home = { id: "5", addressTypeId: 1, addressType: "Home", city: "Pune", area: "Baner", plotNo: "", lane: "", isPrimary: true };

  test("primary details go on the saved primary address and extra addresses are added", () => {
    const merged = mergeBrowserAddresses([home], [
      { id: "address_1", addressType: "Home", city: "pune", area: "Baner", lane: "DP Road", isPrimary: true },
      { id: "address_2", addressType: "Office", city: "Mumbai", isPrimary: false },
    ]);
    expect(merged).toEqual([
      expect.objectContaining({ id: "5", lane: "DP Road", isPrimary: true, browserOnly: true }),
      expect.objectContaining({ id: "address_2", addressType: "Office", isPrimary: false, browserOnly: true }),
    ]);
    expect(hasUnsavedAddressDetails(merged)).toBe(true);
    // the same browser copy, read again after a reload, gives the same result
    expect(mergeBrowserAddresses([home], merged)).toEqual(merged);
    expect(buildAddressesPayload({ addresses: merged }, types).map((a) => [a.id, a.addressTypeId])).toEqual([[5, 1], [null, 3]]);
  });

  test("saved details win, saved addresses are not doubled, and copies of saved ones are ignored", () => {
    const saved = [{ ...home, lane: "New Road" }, { id: "6", addressType: "Office", city: "Mumbai", isPrimary: false }];
    const merged = mergeBrowserAddresses(saved, [
      { id: "address_1", addressType: "Home", city: "Pune", lane: "Old Road", isPrimary: true },
      { id: "address_2", addressType: "Office", city: "Mumbai", isPrimary: false },
      { id: "99", addressType: "Work", city: "Nashik", isPrimary: false },
    ]);
    expect(merged).toEqual(saved);
    expect(hasUnsavedAddressDetails(merged)).toBe(false);
  });

  test("a primary address of another city is kept as an extra address, never as a second primary", () => {
    const merged = mergeBrowserAddresses([home], [{ id: "address_1", addressType: "Home", city: "Nashik", lane: "MG Road", isPrimary: true }]);
    expect(merged.map((a) => [a.city, a.isPrimary])).toEqual([["Pune", true], ["Nashik", false]]);
  });
});
