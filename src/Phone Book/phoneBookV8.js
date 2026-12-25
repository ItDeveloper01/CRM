// V8 2026-12-17: Phone Book helpers for Release V8 (address list in the API, VIP / VVIP filter).
// Kept out of PhoneBookRevamp.jsx so they can be tested on their own.

// ---------- Addresses (dbo.LeadAddress, types from CRMMaster.AddressTypeMaster) ----------
// On the screen an address has addressTypeId, addressName (only for type Other) and addressType, the
// label on its card ("Home", "Farm house"). Addresses kept in the browser before Release V8 have only
// the label; resolveAddressType finds their type.
const OTHER_TYPE_CODE = "OTHER";
const ADDRESS_DETAIL_FIELDS = ["plotNo", "lane", "landmark", "state", "pinCode"];
const ADDRESS_CONTENT_FIELDS = [...ADDRESS_DETAIL_FIELDS, "area", "city"];
const text = (value) => String(value ?? "").trim();
const sameText = (a, b) => text(a).toLowerCase() === text(b).toLowerCase();
const hasAny = (address, fields) => fields.some((field) => text(address?.[field]));
const isSavedId = (id) => /^\d+$/.test(String(id ?? ""));

// The wedding anniversary is asked and kept only for a married contact (names from the marital status master)
export const isMarriedStatus = (statuses, id) => {
  const item = (statuses || []).find((m) => String(m.id ?? m.Id) === String(id ?? ""));
  const name = String(item?.maritalStatusName ?? item?.MaritalStatusName ?? "");
  return /married/i.test(name) && !/un\s*married|never/i.test(name);
};
// While the list is not loaded nobody can be judged, so the date is kept
export const anniversaryToSave = (statuses, form) =>
  !statuses?.length || isMarriedStatus(statuses, form.maritalStatus) ? form.anniversaryDate || "" : "";

export const addressHasContent = (address) => hasAny(address, ADDRESS_CONTENT_FIELDS);

// Release V8: an address the user removed stays on the form with removed: true until the contact is saved
// (Undo clears the mark). These are the addresses that remain; when the primary one is marked, the first of
// the others is the primary.
export const withoutRemovedAddresses = (addresses) => {
  const left = (addresses || []).filter((address) => !address.removed);
  return !left.length || left.some((address) => address.isPrimary)
    ? left
    : left.map((address, index) => ({ ...address, isPrimary: index === 0 }));
};
// Saving another address at once must not remove the marked ones early: they are sent like the others.
// A marked address that is not in the CRM has nothing to keep there, so it only stays on the form.
export const splitAddressesToSaveNow = (addresses) => {
  const isOnlyOnForm = (address) => address.removed && !isSavedId(address.id);
  return {
    toSave: (addresses || []).filter((address) => !isOnlyOnForm(address)),
    onlyOnForm: (addresses || []).filter(isOnlyOnForm).map((address) => ({ ...address, isPrimary: false })),
  };
};

// Release V8: does the contact form differ from what it was before the first change? Changing something back
// is no change; blank, null and unticked count as the same. City / Area and the two address copies follow
// the addresses, so only the addresses themselves are compared.
const formForCompare = ({ city, area, primaryAddress, officeAddress, addresses, ...rest }) =>
  JSON.stringify({ ...rest, addresses: (addresses || []).filter(addressHasContent) }, (key, value) =>
    value === "" || value === null || value === false ? undefined : value);
export const isContactFormChanged = (before, now) =>
  Boolean(before) && before !== now && formForCompare(before) !== formForCompare(now);
export const isOtherAddressType = (type) => type?.code === OTHER_TYPE_CODE;

// -> { type, addressTypeId, addressName }; a label that is not in the master becomes Other + that name
export const resolveAddressType = (address, addressTypes = []) => {
  if (address?.addressTypeId) {
    const type = addressTypes.find((item) => item.addressTypeId === address.addressTypeId);
    return { type, addressTypeId: address.addressTypeId, addressName: text(address.addressName) };
  }
  const label = text(address?.addressType) || "Home";
  const other = addressTypes.find(isOtherAddressType);
  const type = addressTypes.find((item) => sameText(item.name, label)) || other;
  return {
    type,
    addressTypeId: type?.addressTypeId ?? null,
    addressName: isOtherAddressType(type) ? text(address?.addressName) || label : "",
  };
};

// Every address of the contact, as the API's SaveLeadAddressDto array.
// Ids made on the screen ("address_...") are new addresses (id null); ids from the API are numbers.
export const buildAddressesPayload = (contact, addressTypes) =>
  (contact.addresses || []).filter(addressHasContent).map((address) => {
    const { addressTypeId, addressName } = resolveAddressType(address, addressTypes);
    return {
      id: isSavedId(address.id) ? Number(address.id) : null,
      addressTypeId,
      addressName: addressName || null,
      plotNo: text(address.plotNo) || null,
      lane: text(address.lane) || null,
      landmark: text(address.landmark) || null,
      area: text(address.area) || null,
      city: text(address.city) || null,
      state: text(address.state) || null,
      pinCode: text(address.pinCode) || null,
      country: text(address.country) || "India",
      isPrimary: !!address.isPrimary,
    };
  });

// Addresses as the API returns them (LeadAddressDto array) -> the screen's address cards
export const mapAddressesFromApi = (addresses) =>
  (addresses || []).map((address) => ({
    id: String(address.id),
    addressTypeId: address.addressTypeId,
    addressName: address.addressName || "",
    addressType: address.addressName || address.addressTypeName || "",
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

// Addresses typed before Release V8 are only in this browser. They are kept there (browserOnly) and
// shown with the saved ones until the contact is saved, which stores them in the CRM.
export const isBrowserAddress = (address) => !isSavedId(address?.id) || !!address?.browserOnly;
export const mergeBrowserAddresses = (savedAddresses, cachedAddresses) => {
  const merged = savedAddresses.map((address) => ({ ...address }));
  (cachedAddresses || [])
    .filter((address) => isBrowserAddress(address) && addressHasContent(address))
    .forEach((address, position) => {
      const primaryIndex = merged.findIndex((item) => item.isPrimary);
      const primary = merged[primaryIndex];
      if (address.isPrimary) {
        // City and Area were saved to the CRM already; only the other details can be missing there
        if (!hasAny(address, ADDRESS_DETAIL_FIELDS)) return;
        if (primary && sameText(primary.city, address.city)) {
          if (hasAny(primary, ADDRESS_DETAIL_FIELDS)) return; // the CRM has newer details
          merged[primaryIndex] = {
            ...address,
            id: primary.id,
            city: primary.city,
            area: primary.area || address.area || "",
            isPrimary: true,
            browserOnly: true,
          };
          return;
        }
      }
      const known = merged.some((item) =>
        ["addressType", "plotNo", "lane", "area", "city"].every((field) => sameText(item[field], address[field])));
      if (known) return;
      merged.push({
        ...address,
        id: isSavedId(address.id) ? `address_browser_${address.id}_${position}` : address.id,
        isPrimary: merged.length === 0,
        browserOnly: true,
      });
    });
  return merged;
};
// Is there anything in these browser addresses that the CRM does not have?
export const hasUnsavedAddressDetails = (addresses) =>
  (addresses || []).some((address) =>
    isBrowserAddress(address) && addressHasContent(address) &&
    (!address.isPrimary || hasAny(address, ADDRESS_DETAIL_FIELDS)));

// Customer category filter (// V8 2026-12-17): VIP, VVIP or both
const categoryCode = (name) => String(name || "").replace(/[\s.-]/g, "").toUpperCase();
export const matchesCategoryFilter = (filter, name) => {
  if (filter === "All") return true;
  const code = categoryCode(name);
  return filter === "VIP_VVIP" ? code === "VIP" || code === "VVIP" : code === filter;
};
