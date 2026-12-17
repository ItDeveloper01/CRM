// V8 2026-12-17: Phone Book helpers for Release V8 (address list in the API, VIP / VVIP filter).
// Kept out of PhoneBookRevamp.jsx so they can be tested on their own.

// V8 2026-12-17: every address of the contact, as the API's SaveLeadAddressDto list.
// Ids made on the screen ("address_...") are new addresses (id null); ids from the API are numbers.
export const buildAddressesPayload = (contact) =>
  (contact.addresses || [])
    .filter((address) =>
      ["plotNo", "lane", "landmark", "area", "city", "state", "pinCode"].some(
        (field) => String(address?.[field] || "").trim(),
      ))
    .map((address) => ({
      id: /^\d+$/.test(String(address.id ?? "")) ? Number(address.id) : null,
      addressType: String(address.addressType || "").trim() || "Home",
      plotNo: address.plotNo?.trim() || null,
      lane: address.lane?.trim() || null,
      landmark: address.landmark?.trim() || null,
      area: address.area?.trim() || null,
      city: address.city?.trim() || null,
      state: address.state?.trim() || null,
      pinCode: address.pinCode?.trim() || null,
      country: address.country?.trim() || "India",
      isPrimary: !!address.isPrimary,
    }));

// // V8 2026-12-17: addresses as the API returns them (LeadAddressDto) -> the screen's address cards
export const mapAddressesFromApi = (addresses) =>
  (addresses || []).map((address) => ({
    id: String(address.id),
    addressType: address.addressType || "Home",
    plotNo: address.plotNo || "",
    lane: address.lane || "",
    landmark: address.landmark || "",
    area: address.area || "",
    city: address.city || "",
    state: address.state || "",
    pinCode: address.pinCode || "",
    country: address.country || "India",
    isPrimary: !!address.isPrimary,
  }));

// Customer category filter (// V8 2026-12-17): VIP, VVIP or both
const categoryCode = (name) => String(name || "").replace(/[\s.-]/g, "").toUpperCase();
export const matchesCategoryFilter = (filter, name) => {
  if (filter === "All") return true;
  const code = categoryCode(name);
  return filter === "VIP_VVIP" ? code === "VIP" || code === "VVIP" : code === filter;
};
