// V8 2026-12-17: VIP / VVIP filter and the address list sent to / read from the API
import { buildAddressesPayload, mapAddressesFromApi, matchesCategoryFilter } from "./phoneBookV8";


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
  test("sends every filled address; screen ids are new (null), API ids are numbers", () => {
    const payload = buildAddressesPayload({
      addresses: [
        { id: "address_1734", addressType: "Home", plotNo: " 12 ", city: "Pune", pinCode: "411038", isPrimary: true },
        { id: "57", addressType: "Office", lane: "FC Road", city: "Pune", country: "" },
        { id: "address_x", addressType: "Empty one" },
      ],
    });
    expect(payload).toEqual([
      { id: null, addressType: "Home", plotNo: "12", lane: null, landmark: null, area: null, city: "Pune", state: null, pinCode: "411038", country: "India", isPrimary: true },
      { id: 57, addressType: "Office", plotNo: null, lane: "FC Road", landmark: null, area: null, city: "Pune", state: null, pinCode: null, country: "India", isPrimary: false },
    ]);
  });

  test("addresses from the API become address cards", () => {
    expect(mapAddressesFromApi([{ id: 57, addressType: "Office", city: "Pune", isPrimary: true, country: "India" }])).toEqual([
      { id: "57", addressType: "Office", plotNo: "", lane: "", landmark: "", area: "", city: "Pune", state: "", pinCode: "", country: "India", isPrimary: true },
    ]);
  });
});
