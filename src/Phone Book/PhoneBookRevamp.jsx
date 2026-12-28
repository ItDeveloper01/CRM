import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useUnsavedChangesGuard from "./useUnsavedChangesGuard"; // Release V8
import PersonalDetailsTab from "./components/PersonalDetailsTab";
import {
  buildAddressesPayload, hasUnsavedAddressDetails, isBrowserAddress, mapAddressesFromApi,
  matchesCategoryFilter, isContactFormChanged, mergeBrowserAddresses, splitAddressesToSaveNow, withoutRemovedAddresses,
  anniversaryToSave,
} from "./phoneBookV8"; // V8 2026-12-17
import ContactMethodsTab from "./components/ContactMethodsTab";
import EnquiriesTab from "./components/EnquiriesTab"; // Release V8
import { statusTone } from "../CallOutreach/callOutreachHelpers"; // Release V8
import FamilyDetailsTab from "./components/FamilyDetailsTab";
import TravelDetailsTab from "./components/TravelDetailsTab";
import AddressDetailsTab from "./components/AddressDetailsTab";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import MessageBox from "../MessageBox";
import {
  createPhoneBookContact,
  getPhoneBookBranches,
  getPhoneBookContactGrid,
  getPhoneBookContacts,
  getMyPhoneBookAccess, // Release V8 · Phone Book access
  getPhoneBookFilterOptions,
  getCustomerEnquirySummary,
  getPhoneBookCountries,
  getPhoneBookEmergencyContactRelations,
  getPhoneBookEmergencyContacts,
  getPhoneBookCustomerTypes,
  findPhoneBookMatches,
  savePhoneBookContactGrid,
  saveCustomerAddresses, // Release V8
  savePhoneBookEmergencyContacts,
  getPhoneBookMaritalStatus,
  getPhoneBookAddressTypes, // Release V8
  getPhoneBookCompanyType
} from "../api/phoneBookApi";
import {
  MAX_EMERGENCY_CONTACTS,
  isSamePhonePair,
  normalizePhoneDigits,
  validateEmergencyContactRows,
  validatePhonePair,
} from "./phoneValidation";
import {
  buildPhoneBookFailureWorkbook,
  buildPhoneBookWorkbook,
  createPhoneBookLookups,
  mapPhoneBookWorkbookValues,
  parsePhoneBookWorkbook,
  PHONEBOOK_TYPES,
} from "./phoneBookWorkbook";
import "./PhoneBookRevamp.css";
// Same wait cursor / spinner overlay used across the app (Lead form, dashboards, lists)
import { LoadingOverlay } from "../LeadsSharedTable";
// import PhoneBookExtraTabs, { EXTRA_TAB_DEFINITIONS } from "../PhoneBookPrototype/PhoneBookExtraTabs"; // PROTOTYPE (remove with src/PhoneBookPrototype)

// Release V8 · Phone Book (2026-12-22): the browser copy holds only details the CRM does not store
// (photo, timeline, extra addresses...), per user, and only for contacts that have such details. It is
// never used to show the list: the list always comes from the server, page by page.
const CONTACT_PAGE_SIZE = 100; // Release V8: contacts per page while scrolling
const LEGACY_STORAGE_KEY = "phonebook_contacts_v1"; // old copy shared by every user of the browser
let STORAGE_KEY = LEGACY_STORAGE_KEY;
const setPhoneBookCacheUser = (userId) => {
  STORAGE_KEY = userId ? `${LEGACY_STORAGE_KEY}:${String(userId).toLowerCase()}` : LEGACY_STORAGE_KEY;
};
const readCachedPhoneBookContacts = () => {
  try {
    // first use for this user: start from the old shared copy, so local details are not lost
    // (it only fills in contacts the server lists for this user)
    const saved = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter((contact) => /^\d+$/.test(String(contact.id)))
      : [];
  } catch (error) {
    console.error("Unable to read cached phonebook details.", error);
    return [];
  }
};
// id -> cached entry, so each contact is matched in one step (not a scan of the whole copy)
const readCachedPhoneBookMap = () =>
  new Map(readCachedPhoneBookContacts().map((contact) => [String(contact.id), contact]));

// The browser cache only needs what the CRM API does not send back. These fields are
// always re-read from the API (list, contact grid, emergency contacts), so they are not
// cached: caching full contacts went over the browser's ~5 MB localStorage limit.
const API_FIELDS_NOT_CACHED = [
  "prefix",
  "firstName",
  "middleName",
  "lastName",
  "gender",
  "customerType",
  "company",
  "designation",
  "industry",
  "department",
  "customerSince",
  "anniversaryDate", // LAYOUT 2026-12-16
  "maritalStatus",
  "phones",
  "emails",
  "emergencyContacts",
  // Release V8: from the server on every load
  "createdByUserId",
  "createdByName",
  "createdAt",
  "enquiryCounts",
];
const toCacheEntry = (contact, { withPhoto = true } = {}) => {
  const entry = { ...contact };
  API_FIELDS_NOT_CACHED.forEach((field) => delete entry[field]);
  if (!withPhoto) delete entry.photo;
  // Release V8: saved addresses come from the API; only the ones not saved yet stay in the browser
  if (entry.addresses) entry.addresses = entry.addresses.filter(isBrowserAddress);
  ["primaryAddress", "officeAddress"].forEach((field) => {
    if (entry[field] && !isBrowserAddress(entry[field])) delete entry[field];
  });
  return entry;
};
// Fields filled from the CRM on every load: they alone do not make a contact worth keeping in the copy
const API_FILLED_FIELDS = new Set([
  "id", "city", "area", "dateOfBirth", "homeBranchId", "companyDetails", "primaryAddress", "isOwnCompany",
]);
const isBlankValue = (value) =>
  value === undefined || value === null || value === "" || value === false ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0);
const hasLocalOnlyDetails = (entry) =>
  Object.entries(entry).some(([key, value]) => {
    if (API_FILLED_FIELDS.has(key) || isBlankValue(value)) return false;
    if (key === "addresses") {
      return hasUnsavedAddressDetails(value);
    }
    return JSON.stringify(value) !== JSON.stringify(emptyContact[key]);
  });
const isStorageQuotaError = (error) =>
  error?.name === "QuotaExceededError" ||
  error?.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
  error?.code === 22 ||
  error?.code === 1014;
// Returns "full", "withoutPhotos" or "skipped" (nothing cached; the CRM data is not affected)
const writeCachedPhoneBookContacts = (contacts) => {
  // The list holds only the pages loaded so far: keep the copy of contacts not loaded, update the
  // loaded ones, and keep only contacts that have local-only details.
  const merged = readCachedPhoneBookMap();
  const write = (options) => {
    contacts.forEach((contact) => {
      const entry = toCacheEntry(contact, options);
      if (hasLocalOnlyDetails(entry)) merged.set(String(contact.id), entry);
      else merged.delete(String(contact.id));
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...merged.values()]));
  };
  try {
    write();
    return "full";
  } catch (error) {
    if (!isStorageQuotaError(error)) throw error;
  }
  try {
    // free the old (oversized) copy first, then retry without the local photos
    localStorage.removeItem(STORAGE_KEY);
    write({ withPhoto: false });
    return "withoutPhotos";
  } catch (error) {
    if (!isStorageQuotaError(error)) throw error;
    return "skipped";
  }
};

export const DEFAULT_PHONEBOOK_TAB_VISIBILITY = Object.freeze({
  details: true,
  contact: true,
  family: true,
  address: true,
  travel: true,
});

export const DEFAULT_PHONEBOOK_PERMISSIONS = Object.freeze({
  canViewPhonebook: true,
  canViewContact: true,
  canAddContact: true,
  canEditContact: true,
  canDeleteContact: true,
  canImportContacts: true,
  canExportContacts: true,
  tabs: Object.freeze({
    details: Object.freeze({ visible: true, canEdit: true }),
    contact: Object.freeze({ visible: true, canEdit: true }),
    family: Object.freeze({ visible: true, canEdit: true }),
    address: Object.freeze({ visible: true, canEdit: true }),
    travel: Object.freeze({ visible: true, canEdit: true }),
  }),
});

const PHONEBOOK_TAB_DEFINITIONS = [
  { key: "details", label: "Personal details" },
  { key: "contact", label: "Phones & emails" },
  { key: "enquiries", label: "Enquiries" }, // Release V8: like Call Outreach "View travels", read-only
  // ...EXTRA_TAB_DEFINITIONS, // PROTOTYPE (remove with src/PhoneBookPrototype)

  //Uncomment If Required 
  // { key: "family", label: "Family & relations" },
  // { key: "address", label: "Addresses" },
  // { key: "travel", label: "Passport & travel" },
];

const phoneBookCityAreas = {
  Pune: ["Kothrud", "Karvenagar", "Deccan", "Viman Nagar", "Phursungi", "Katraj", "Warje", "Bavdhan", "Baner", "Camp", "Deccan Gymkhana", "Peth Area", "Hadapsar", "Sinhagad Road", "Kondva", "Hinjewadi"],
  PCMC: ["Sangvi", "Dehu", "Nigdi", "Bhosari", "Chakan", "Rajguru Nagar", "VisrantWadi", "Khadki", "Alandi", "Pimpri-Chinchwad"],
  Mumbai: ["Andheri", "Borivali", "Dadar", "Bandra", "Kurla"],
  Aurangabad: ["Cidco", "Nirala Bazar", "Garkheda", "Waluj"],
  Kolhapur: ["Shahupuri", "Laxmipuri", "Rajaram Puri"],
  Ahemdabad: ["Maninagar", "Navrangpura", "Satellite", "Bopal"],
  Nashik: ["Panchavati", " Indira Nagar", "Satpur", "CIDCO", "Govind Nagar", "Gangapur Road","College Road","Yeola","Manmad","Dhule","City Center" ],
  Other: ["Other"],
};

const createBlankEmergencyContact = () => ({
  countryCode: "",
  phone: "",
  relativeName: "",
  relationCode: "",
  relationName: null,
  profession: "",
});

//helper for company details 
const blankCompanyDetails = () => ({
  companyName: "",
  legalName: "",
  gstNumber: "",
  panNumber: "",
  companyEmail: "",
  companyPhone: "",
  website: "",
  companyType: "",
});

const normalizeCompanyDetails = (value) => {
  if (Array.isArray(value)) {
    return { ...blankCompanyDetails(), ...(value[0] || {}) };
  }
  const { 0: nested, ...flat } = value || {};
  return { ...blankCompanyDetails(), ...(nested || {}), ...flat };
};

// const buildCompanyDetailsPayload = (contact) => {
//   const details = normalizeCompanyDetails(contact.companyDetails);
//   Object.keys(blankCompanyDetails()).forEach((key) => {
//     details[key] = String(details[key] ?? "").trim();
//   });
//   details.companyName = details.companyName || (contact.company || "").trim();

//   const hasValue = Object.keys(blankCompanyDetails()).some((key) => details[key]);
//   return hasValue ? [details] : [];
// };

// // V8 2026-12-17: buildAddressesPayload, mapAddressesFromApi and matchesCategoryFilter are in ./phoneBookV8.js

const buildCompanyDetailsPayload = (contact) => {
  const details = normalizeCompanyDetails(contact.companyDetails);
  // Object.keys(blankCompanyDetails()).forEach((key) => {
  //   details[key] = String(details[key] ?? "").trim();
  // });

  // const hasValue = Object.keys(blankCompanyDetails()).some((key) => details[key]);
  Object.keys(blankCompanyDetails()).forEach((key) => {
    if (key === "companyType") {
      details[key] =
        details[key] !== "" &&
        details[key] !== null &&
        details[key] !== undefined
          ? Number(details[key])
          : null;
    } else {
      details[key] = String(details[key] ?? "").trim();
    }
  });

  const hasValue = Object.keys(blankCompanyDetails()).some(
    (key) => details[key] !== "" && details[key] !== null
  );

  return hasValue ? [details] : [];
};


const emptyContact = {
  id: "",
  prefix: "",
  firstName: "",
  middleName: "",
  lastName: "",
  gender: "",
  dateOfBirth: "",
  homeBranchId: "",
  city: "",
  area: "",
  maritalStatus: "",
  company: "",
  designation: "",
  industry: "",
  department: "",
  customerSince: "",
  anniversaryDate: "", // LAYOUT 2026-12-16
  userId: "",
  source: "",
  assignedAgent: "",
  lastContactedAt: "",
  nextFollowUp: "",
  linkedEnquiries: [],
  timeline: [],
  followUps: [],
  documents: [],
  photo: "",
  isOwnCompany: false,
//   companyDetails: 
//   [
//     {
//     companyName: "",
//     legalName: "",
//     gstNumber: "",
//     panNumber: "",
//     companyEmail: "",
//     companyPhone: "",
//     website: "",
//     companyType: "",
//   }
// ],
companyDetails: blankCompanyDetails(),

  passport: {
    passportNumber: "",
    nationality: "Indian",
    issueDate: "",
    expiryDate: "",
    placeOfIssue: "",
  },
  visas: [],
  travelHistory: [],
  interests: [],
  familyTags: [],
  emergencyContact: { name: "", relation: "", phone: "", email: "" },
  emergencyContacts: [createBlankEmergencyContact()],
  customerType: "",
  priority: "Normal",
  phones: [{ type: "Primary", number: "", whatsapp: false }],
  emails: [{ type: "Primary", email: "" }],
  familyName: "",
  relation: "",
  familyDetails: "",
  familyMembers: [],
  addresses: [
    {
      id: "address_1",
      addressType: "Home",
      isPrimary: true,
      lane: "",
      plotNo: "",
      area: "",
      city: "",
      state: "",
      pinCode: "",
      country: "India",
    },
  ],
  primaryAddress: {
    addressType: "Home",
    lane: "",
    plotNo: "",
    area: "",
    city: "",
    state: "",
    pinCode: "",
    country: "India",
  },
  officeAddress: {
    addressType: "Office",
    lane: "",
    plotNo: "",
    area: "",
    city: "",
    state: "",
    pinCode: "",
    country: "India",
  },
  notes: "",
};

const getFullName = (contact) =>
  `${contact.prefix ? `${contact.prefix} ` : ""}${contact.firstName || ""} ${contact.lastName || ""}`.trim();
// Contact list label: last name first, then first name, then title
const getListName = (contact) =>
  [contact.lastName, contact.firstName, contact.prefix]
    .map((part) => (part || "").trim())
    .filter(Boolean)
    .join(", ");
const getInitials = (contact) =>
  `${contact.firstName?.[0] || ""}${contact.lastName?.[0] || ""}`.toUpperCase() ||
  "?";
const firstPhone = (contact) => {
  const phone = firstPhoneDetails(contact);
  return phone
    ? `${phone.countryCode ? `${phone.countryCode} ` : ""}${phone.number}`
    : "—";
};
const firstPhoneDetails = (contact) =>
  contact.phones?.find((item) => item.type === "Primary" && item.number) ||
  contact.phones?.find((item) => item.number) ||
  null;
const dialableNumber = (phone) =>
  `${phone?.countryCode || ""}${phone?.number || ""}`.replace(/[^\d+]/g, "");
const primaryEmail = (contact) =>
  contact.emails?.find((e) => e.type === "Primary" && e.email)?.email ||
  contact.emails?.find((e) => e.email)?.email ||
  "—";
const contactTypeNames = {
  PRIMARY: "Primary",
  SECONDARY: "Secondary",
  WORK: "Work",
  OFFICE: "Office",
  OTHER: "Other",
};
// Release V8: the address fields of a contact, from the addresses the API returned
const savedAddressFields = (savedAddresses) => {
  const addresses = mapAddressesFromApi(savedAddresses);
  return {
    addresses,
    primaryAddress: addresses.find((item) => item.isPrimary) || blankAddress("Home"),
    officeAddress: addresses.find((item) => item.addressType === "Office") || blankAddress("Office"),
  };
};
const mapLeadToContact = (lead, cachedContacts = new Map()) => {
  // Release V8: a Map (id -> entry); an array still works for old callers
  const cached = cachedContacts instanceof Map
    ? cachedContacts.get(String(lead.leadId))
    : cachedContacts.find((contact) => String(contact.id) === String(lead.leadId));
  const address = {
    ...blankAddress("Home"),
    ...(cached?.primaryAddress || {}),
    city: lead.city || "",
    area: lead.area || "",
  };
  // Release V8: addresses still only in this browser (never ones the CRM returned earlier)
  const browserAddresses = (cached?.addresses || []).filter(isBrowserAddress);
  return {
    ...emptyContact,
    ...cached,
    id: String(lead.leadId),
    prefix: lead.title || "",
    firstName: lead.firstName || "",
    middleName: lead.middleName || "",
    lastName: lead.lastName || "",
    // gender: lead.gender || "",
    gender: (lead.gender ?? "").trim(),
    dateOfBirth: lead.birthDate || cached?.dateOfBirth || "",
    homeBranchId: lead.homeBranchId ?? cached?.homeBranchId ?? "",
    customerType: lead.customerType ?? "",
    company: lead.companyName || "",
    designation: lead.designation || "",
    industry: lead.industry || "",
    department: lead.department || "",
    customerSince: lead.customerSince || "",
    anniversaryDate: lead.anniversaryDate || "", // LAYOUT 2026-12-16
    // Release V8: who created the customer first, and enquiry counts by status
    createdByUserId: lead.createdByUserId || "",
    createdByName: lead.createdByName || lead.createdByUserId || "",
    createdAt: lead.createdAt || "",
    enquiryCounts: lead.enquiryCounts || null,
    maritalStatus: lead.maritalStatus ?? "",
    city: lead.city || cached?.city || "",
    area: lead.area || cached?.area || "",
    companyDetails: normalizeCompanyDetails(
      lead.companyDetails ?? cached?.companyDetails,
    ),
    phones: [{
      type: "Primary",
      number: lead.phone || "",
      countryCode: lead.countryCode || "",
      whatsapp: !!lead.isWhatsApp,
    }],
    emails: [{ type: "Primary", email: lead.email || "" }],
    primaryAddress: address,
    // Release V8: the API returns the address array; addresses typed earlier in this browser and not
    // saved yet are added to it. A contact without saved addresses shows the lead's City / Area.
    addresses: lead.addresses?.length
      ? mergeBrowserAddresses(mapAddressesFromApi(lead.addresses), browserAddresses)
      : browserAddresses.length
      ? browserAddresses.map((item) =>
        item.isPrimary ? { ...item, city: lead.city || "", area: lead.area || "" } : item)
      : [{ id: `address_${lead.leadId}`, ...address, isPrimary: true }],
  };
};
const mapGridRowsToMethods = (rows) => {
  const phones = [];
  const emails = [];
  rows.forEach((row) => {
    const type = contactTypeNames[row.typeCode] || row.typeName;
    if (row.phone || row.isPrimary) {
      phones.push({
        type,
        number: row.phone || "",
        countryCode: row.countryCode || "",
        whatsapp: !!row.isWhatsApp,
      });
    }
    if (row.email || row.isPrimary) {
      emails.push({ type, email: row.email || "" });
    }
  });
  return {
    phones: phones.length ? phones : [{ type: "Primary", number: "", countryCode: "", whatsapp: false }],
    emails: emails.length ? emails : [{ type: "Primary", email: "" }],
  };
};
const mapFormToGridRows = (form) => {
  const typeCodes = {
    Primary: "PRIMARY",
    Secondary: "SECONDARY",
    Work: "WORK",
    Office: "OFFICE",
    Other: "OTHER",
  };
  return Object.entries(typeCodes).map(([type, typeCode]) => {
    const phone = form.phones?.find((item) => item.type === type) || {};
    const email = form.emails?.find((item) => item.type === type) || {};
    return {
      typeCode,
      phone: phone.number?.trim() || null,
      countryCode: phone.countryCode?.trim() || null,
      email: email.email?.trim() || null,
      isWhatsApp: !!phone.whatsapp,
    };
  });
};
const formatLastContacted = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
  if (days === 0) return "Today";
  if (days < 7) return `${days}d ago`;
  if (days < 28) return `${Math.floor(days / 7)}w ago`;
  return date.toLocaleDateString();
};
// Customer category name for an id, and whether it is a VIP / VVIP category (crown)
const getCustomerTypeName = (customerTypes, id) => {
  if (id === null || id === undefined || id === "") return "";
  const item = (customerTypes || []).find((x) => String(x.id ?? x.Id) === String(id));
  return item?.customerType ?? item?.CustomerType ?? "";
};
const isPremiumCustomerType = (name) =>
  /^v+ip$/i.test(String(name || "").replace(/[\s.-]/g, ""));
// New contacts start with the "General" customer category when the list has one
const getDefaultCustomerTypeId = (customerTypes) => {
  const item = (customerTypes || []).find(
    (x) => String(x.customerType ?? x.CustomerType ?? "").trim().toLowerCase() === "general",
  );
  const id = item?.id ?? item?.Id;
  return id === null || id === undefined ? "" : String(id);
};
const CrownIcon = ({ className = "" }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`phonebook-crown ${className}`}>
    <path fill="currentColor" d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5L3 7zm2.2 13h13.6v1.6H5.2z" />
  </svg>
);

const blankAddress = (type) => ({
  addressType: type,
  lane: "",
  plotNo: "",
  area: "",
  city: "",
  state: "",
  pinCode: "",
  country: "India",
});

const phoneBookWorkbookRow = (
  contact,
  gridRows,
  emergencyRows,
  branches,
  customerTypes,
  relationships,
  maritalStatuses = [],
  companyTypes = [],
) => {
  const branch = branches.find(
    (item) => String(item.id ?? item.Id) === String(contact.homeBranchId),
  );
  const customerType = customerTypes.find(
    (item) => String(item.id ?? item.Id) === String(contact.customerType),
  );

  // const maritalStatus = maritalStatus.find(
  //   (item) => String(item.id ?? item.Id) === String(contact.maritalStatus),
  // );
  const maritalStatusItem = maritalStatuses.find(
    (item) => String(item.id ?? item.Id) === String(contact.maritalStatus),
  );
  const companyTypeValue = contact.companyDetails?.companyType;
  const companyTypeItem = companyTypes.find((item) => {
    const id = item.id ?? item.Id;
    const name =
      item.companyTypeName ??
      item.CompanyTypeName ??
      item.companyType ??
      item.CompanyType ??
      item.name ??
      item.Name;
    return (
      String(id) === String(companyTypeValue) ||
      String(name || "").trim().toLowerCase() ===
        String(companyTypeValue || "").trim().toLowerCase()
    );
  });
  const companyTypeName =
    companyTypeItem?.companyTypeName ??
    companyTypeItem?.CompanyTypeName ??
    companyTypeItem?.companyType ??
    companyTypeItem?.CompanyType ??
    companyTypeItem?.name ??
    companyTypeItem?.Name ??
    "";

  const row = {
    Prefix: contact.prefix || "",
    "First name": contact.firstName || "",
    "Middle name": contact.middleName || "",
    "Last name": contact.lastName || "",
    Gender: contact.gender || "",
    "Date of birth": contact.dateOfBirth || "",
    "Home branch": branch?.branch || branch?.branchName || branch?.BranchName || "",
    "Customer type":
      customerType?.customerType || customerType?.CustomerType || "",
    Company: contact.company || "",
    Designation: contact.designation || "",
    Industry: contact.industry || "",
    Department: contact.department || "",
    "Customer since": contact.customerSince || "",
    City: contact.city || "",
    Area: contact.area || "",
    // "Marital status": contact.maritalStatus || "",
    // "Marital status": maritalStatus?.maritalStatus || maritalStatus.MaritalStatus || "",
    //Pass the maritalStatusName(This is coulmn name of name column) column name so it will show name in th place of if of specified id
    "Marital status":
      maritalStatusItem?.maritalStatusName ??
      maritalStatusItem?.MaritalStatusName ??
      maritalStatusItem?.maritalStatus ??
      maritalStatusItem?.MaritalStatus ??
      "",
    // || maritalStatusItem?.maritalStatus
    // Source, Customer ID and Category removed from the workbook (no longer used)
    "Company name": contact.companyDetails?.companyName || "",
    "Legal / registered company name": contact.companyDetails?.legalName || "",
    "GST number": contact.companyDetails?.gstNumber || "",
    "PAN number": contact.companyDetails?.panNumber || "",
    "Company type": companyTypeName,
    "Company email": contact.companyDetails?.companyEmail || "",
    "Company phone": contact.companyDetails?.companyPhone || "",
    Website: contact.companyDetails?.website || "",
  };
  const methods = mapGridRowsToMethods(gridRows);
  PHONEBOOK_TYPES.forEach((type) => {
    const phone = methods.phones.find((item) => item.type === type) || {};
    const email = methods.emails.find((item) => item.type === type) || {};
    row[`${type} country code`] = phone.countryCode || "";
    row[`${type} phone`] = phone.number || "";
    row[`${type} WhatsApp`] = phone.whatsapp ? "Yes" : "No";
    row[`${type} email`] = email.email || "";
  });
  emergencyRows.slice(0, MAX_EMERGENCY_CONTACTS).forEach((item, index) => {
    const slot = index + 1;
    const relationship = relationships.find(
      (relation) => relation.code === item.relationCode,
    );
    row[`Emergency ${slot} country code`] = item.countryCode || "";
    row[`Emergency ${slot} phone`] = item.phone || "";
    row[`Emergency ${slot} relative name`] = item.relativeName || "";
    row[`Emergency ${slot} relationship`] =
      item.relationName || relationship?.name || "";
    row[`Emergency ${slot} profession`] = item.profession || "";
  });
  return row;
};

const downloadWorkbook = (buffer, filename) => {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const loadFreshPhoneBookLookups = async (token) => {
  const [branches, countries, relationships, customerTypes,maritalStatuses,companyType] = await Promise.all([
    getPhoneBookBranches(token),
    getPhoneBookCountries(),
    getPhoneBookEmergencyContactRelations(token),
    getPhoneBookCustomerTypes(token),
    getPhoneBookMaritalStatus(token),
    getPhoneBookCompanyType(token),
  ]);
  if (!Array.isArray(branches) || !branches.length) {
    throw new Error("No home branches were returned from the database.");
  }
  if (!Array.isArray(countries) || !countries.length) {
    throw new Error("No country dialing codes were returned from the database.");
  }
  if (!Array.isArray(relationships) || !relationships.length) {
    throw new Error("No emergency-contact relationships were returned from the database.");
  }
  if (!Array.isArray(customerTypes)) {
    throw new Error("Customer types could not be loaded from the database.");
  }

  if (!Array.isArray(maritalStatuses)) {
    throw new Error("Marital statuses could not be loaded from the database.");
  }
   if (!Array.isArray(companyType)) {
    throw new Error("Company Types could not be loaded from the database.");
  }

  return { branches, countries, relationships, customerTypes,maritalStatuses,companyType };
};

const createContactForm = (contact) => {
  const legacyAddresses = contact.addresses?.some(
    (address) => address.city || address.lane || address.plotNo || address.area,
  )
    ? contact.addresses
    : [
      {
        id: "legacy_home",
        ...blankAddress("Home"),
        ...(contact.primaryAddress || {}),
        isPrimary: true,
      },
      ...(contact.officeAddress &&
        Object.values(contact.officeAddress).some(
          (value) => value && !["Office", "India"].includes(value),
        )
        ? [
          {
            id: "legacy_office",
            ...blankAddress("Office"),
            ...contact.officeAddress,
            isPrimary: false,
          },
        ]
        : []),
    ];

  return {
    ...emptyContact,
    ...contact,
    gender: (contact.gender ?? "").trim(),
    phones: contact.phones?.length
      ? contact.phones.map((item) => ({ ...item }))
      : [{ type: "Primary", number: "", whatsapp: false }],
    emails: contact.emails?.length
      ? contact.emails.map((item) => ({ ...item }))
      : [{ type: "Primary", email: "" }],
    // companyDetails: {
    //   ...emptyContact.companyDetails,
    //   ...(contact.companyDetails || {}),
    // },
    companyDetails: normalizeCompanyDetails(contact.companyDetails),
    passport: { ...emptyContact.passport, ...(contact.passport || {}) },
    emergencyContact: {
      ...emptyContact.emergencyContact,
      ...(contact.emergencyContact || {}),
    },
    emergencyContacts: contact.emergencyContacts?.length
      ? contact.emergencyContacts.map((item) => ({ ...item }))
      : [createBlankEmergencyContact()],
    visas: (contact.visas || []).map((item) => ({ ...item })),
    travelHistory: (contact.travelHistory || []).map((item) => ({ ...item })),
    interests: contact.interests || [],
    familyTags: contact.familyTags || [],
    familyMembers: (contact.familyMembers || []).map((item) => ({ ...item })),
    addresses: legacyAddresses,
  };
};

const validateContact = (contact, originalContact, editableTabs) => {
  const errors = [];
  const requiredFields = [
    ["prefix", contact.prefix, "Prefix"],
    ["firstName", contact.firstName, "First name"],
    ["lastName", contact.lastName, "Last name"],
    ["gender", contact.gender, "Gender"],
    ["homeBranchId", contact.homeBranchId, "Customer home branch"],
  ];
  if (editableTabs.has("details")) {
    requiredFields.forEach(([field, value, label]) => {
      if (!value?.toString().trim()) {
        errors.push({ tab: "details", field, message: `${label} is required.` });
      }
    });
  }

  if (editableTabs.has("contact")) contact.phones.forEach((phone) => {
    const type = phone.type || "Other";
    const originalPhone = originalContact?.phones?.find(
      (original) => original.type === type,
    );
    const allowUnchangedLegacyPhoneWithoutCode =
      type === "Primary" &&
      !originalPhone?.countryCode &&
      normalizePhoneDigits(originalPhone?.number) === normalizePhoneDigits(phone.number);
    const result = validatePhonePair(phone.countryCode, phone.number, {
      countryCodeField: type === "Primary"
        ? "primaryCountryCode"
        : `phoneCountryCode-${type}`,
      phoneField: type === "Primary"
        ? "primaryPhone"
        : `phoneNumber-${type}`,
      allowUnchangedLegacyPhoneWithoutCode,
    });
    if (!result.valid) {
      errors.push({
        tab: "contact",
        section: "phones",
        field: result.field,
        message: result.message,
      });
    }
  });

  // Primary phone and its country code are mandatory. The loop above skips
  // a blank pair, so check it here (also covers saving before touching the tab).
  // An existing contact that never had a primary phone is not blocked.
  if (editableTabs.has("contact")) {
    const primary = contact.phones?.find((phone) => phone.type === "Primary") || {};
    const originalPrimary = originalContact?.phones?.find(
      (phone) => phone.type === "Primary",
    );
    const legacyWithoutPrimary = originalContact && !originalPrimary?.number?.trim();
    const alreadyFlagged = (field) => errors.some((error) => error.field === field);
    if (!legacyWithoutPrimary) {
      if (!String(primary.countryCode || "").trim() && !alreadyFlagged("primaryCountryCode")) {
        errors.push({
          tab: "contact",
          section: "phones",
          field: "primaryCountryCode",
          message: "Primary country code is required.",
        });
      }
      if (!String(primary.number || "").trim() && !alreadyFlagged("primaryPhone")) {
        errors.push({
          tab: "contact",
          section: "phones",
          field: "primaryPhone",
          message: "Primary phone number is required.",
        });
      }
    }
  }

  if (editableTabs.has("contact")) {
    const emergencyRows = contact.emergencyContacts || [];
    const filledEmergencyRows = emergencyRows.filter((row) =>
      [row.countryCode, row.phone, row.relativeName, row.relationCode, row.profession]
        .some((value) => String(value || "").trim()),
    );
    if (filledEmergencyRows.length > MAX_EMERGENCY_CONTACTS) {
      errors.push({
        tab: "contact",
        section: "emergency",
        field: "emergencyContacts",
        message: `No more than ${MAX_EMERGENCY_CONTACTS} emergency contacts are allowed.`,
      });
    }
    validateEmergencyContactRows(emergencyRows).forEach((error) => {
      errors.push({
        tab: "contact",
        section: "emergency",
        ...error,
      });
    });
  }

  if (editableTabs.has("contact")) contact.emails.forEach(({ email }) => {
    const value = (email || "").trim();
    const unchanged = originalContact?.emails?.some(
      (original) => original.email === email,
    );
    if (value && !unchanged && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors.push({
        tab: "contact",
        message: `Enter a valid email address: ${value}`,
      });
    }
  });

  if (
    editableTabs.has("details") &&
    contact.dateOfBirth &&
    new Date(contact.dateOfBirth).getTime() > Date.now()
  ) {
    errors.push({
      tab: "details",
      message: "Date of birth cannot be in the future.",
    });
  }

  if (
    editableTabs.has("travel") &&
    contact.passport?.issueDate &&
    contact.passport?.expiryDate &&
    contact.passport.expiryDate <= contact.passport.issueDate
  ) {
    errors.push({
      tab: "travel",
      message: "Passport expiry date must be after its issue date.",
    });
  }

  return errors;
};

const getApiValidationErrors = (error) => {
  const personalFieldNames = {
    title: "prefix",
    prefix: "prefix",
    firstname: "firstName",
    middlename: "middleName",
    lastname: "lastName",
    gender: "gender",
    homebranchid: "homeBranchId",
    birthdate: "dateOfBirth",
  };

  return Object.entries(error.errors || {}).flatMap(([apiField, messages]) => {
    const normalizedField = apiField.toLowerCase().replace(/[^a-z0-9]/g, "");
    const personalField = personalFieldNames[normalizedField];
    const isEmergencyContact = normalizedField.startsWith("emergencycontacts");
    const tab = personalField
      ? "details"
      : normalizedField.includes("passport") ||
        normalizedField.includes("travel") ||
        normalizedField.includes("visa")
        ? "travel"
        : normalizedField.includes("address")
          ? "details" // Release V8: the address panel is on the Personal details tab
          : normalizedField.includes("family")
            ? "family"
            : "contact";

    return (Array.isArray(messages) ? messages : [messages])
      .filter(Boolean)
      .map((message) => ({
        tab,
        section: isEmergencyContact
          ? "emergency"
          : personalField
            ? "personal"
            : "phones",
        field: personalField || apiField,
        message,
      }));
  });
};

// ---------- Release V8 · Phone Book enquiry statistics (2026-12-22) ----------
const formatShortDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
// Small "2 open · 3 confirmed · 1 lost" chips in a list row. counts: [{ statusId, statusName, count }]
// from the server (names from CRMMaster.LeadStatusMaster); the colour follows the status name.
function EnquiryChips({ counts }) {
  const shown = Array.isArray(counts) ? counts.filter((item) => item.count > 0) : [];
  if (shown.length === 0) return null;
  return (
    <span className="phonebook-enquiry-chips">
      {shown.map((item) => (
        <span key={item.statusId ?? "none"} className={`phonebook-enquiry-chip is-${statusTone(item.statusName)}`}>
          {item.count} {(item.statusName || "no status").toLowerCase()}
        </span>
      ))}
    </span>
  );
}
export default function PhoneBookRevamp({
  tabVisibility = DEFAULT_PHONEBOOK_TAB_VISIBILITY,
  permissions = DEFAULT_PHONEBOOK_PERMISSIONS,
} = {}) {
  const { user: sessionUser } = useGetSessionUser();
  const { showMessage } = useMessageBox();
  // Release V8: the list starts empty and comes from the server (never from the browser copy)
  setPhoneBookCacheUser(sessionUser?.user?.id ?? sessionUser?.user?.userId);
  const [contacts, setContacts] = useState([]);
  const [hasMoreContacts, setHasMoreContacts] = useState(false);
  const [isLoadingMoreContacts, setIsLoadingMoreContacts] = useState(false);
  const loadedPageRef = useRef(0);
  const loadMoreRef = useRef(null);
  const [search, setSearch] = useState("");
  const [selectedLetter, setSelectedLetter] = useState("");
  const [totalContacts, setTotalContacts] = useState(0);
  const [isLoadingContacts, setIsLoadingContacts] = useState(false);
  // Wait overlay for API calls. A counter, so overlapping calls keep it up
  // until the last one finishes.
  const [waitCount, setWaitCount] = useState(0);
  const [waitLabel, setWaitLabel] = useState("Loading...");
  const beginWait = (label) => {
    setWaitLabel(label);
    setWaitCount((count) => count + 1);
  };
  const endWait = () => setWaitCount((count) => Math.max(0, count - 1));
  const [contactsError, setContactsError] = useState("");
  const [branches, setBranches] = useState([]);
  const [branchLoadError, setBranchLoadError] = useState("");
  const [countries, setCountries] = useState([]);
  const [countryLoadError, setCountryLoadError] = useState("");
  const [emergencyRelations, setEmergencyRelations] = useState([]);
  const [emergencyRelationsError, setEmergencyRelationsError] = useState("");
  const [emergencyContactsLoadedId, setEmergencyContactsLoadedId] = useState("");
  const [emergencyContactsLoadError, setEmergencyContactsLoadError] = useState("");
  const [customerTypes, setCustomerTypes] = useState([]);
  const [customerTypeLoadError, setCustomerTypeLoadError] = useState("");
  const [maritalStatus, setMaritalStatus] = useState([]);
  const [maritalStatusLoadError, setMaritalStatusLoadError] = useState("");
  const [addressTypes, setAddressTypes] = useState([]); // Release V8: CRMMaster.AddressTypeMaster
  const [addressTypesError, setAddressTypesError] = useState("");
  const [companyType, setCompanyType] = useState([]);
  const [companyTypeLoadError, setCompanyTypeLoadError] = useState("");
  const [phoneMatches, setPhoneMatches] = useState({});
  const [duplicateConfirmation, setDuplicateConfirmation] = useState(null);
  const duplicateConfirmationResolver = useRef(null);
  const [pendingImportReport, setPendingImportReport] = useState(null);
  const [hasLoadedContacts, setHasLoadedContacts] = useState(false);
  const [cityFilter, setCityFilter] = useState("All");
  const [createdByFilter, setCreatedByFilter] = useState("All"); // Release V8: Lead.CreatedBy_UserID
  const [branchFilter, setBranchFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("A-Z");
  const [selectedContactId, setSelectedContactId] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  // Release V8 · Phone Book access (2026-12-22): only users with EditPrimaryNumber (SuperAdmin) may
  // change an existing customer's primary mobile number; the server enforces it too.
  const [canEditPrimaryNumber, setCanEditPrimaryNumber] = useState(false);
  // "Show customers of": "" = default (everyone for ViewAll, else my own), "me", "team", "all" or a user id
  const [phoneBookAccess, setPhoneBookAccess] = useState(null);
  const [ownerFilter, setOwnerFilter] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    getMyPhoneBookAccess(controller.signal)
      .then((access) => {
        setPhoneBookAccess(access || null);
        setCanEditPrimaryNumber(Boolean(access?.canEditPrimaryNumber));
      })
      .catch(() => setCanEditPrimaryNumber(false));
    return () => controller.abort();
  }, []);
  const teamMembers = phoneBookAccess?.teamMembers || [];
  const showOwnerFilter = Boolean(phoneBookAccess?.canViewAll) ||
    (Boolean(phoneBookAccess?.canViewTeam) && teamMembers.length > 0);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyContact);
  // Release V8: the form as it was before the user's first change (null = nothing changed since it was
  // opened or saved). Used for the "Unsaved changes" bar and to ask before the changes are lost.
  const [formBeforeChanges, setFormBeforeChanges] = useState(null);
  const [isAddressPopupTouched, setIsAddressPopupTouched] = useState(false);
  const isFormChanged = useMemo(() => isContactFormChanged(formBeforeChanges, form), [formBeforeChanges, form]);
  const hasUnsavedChanges = isFormChanged || isAddressPopupTouched;
  const unsavedGuard = useUnsavedChangesGuard(hasUnsavedChanges);
  const forgetChanges = () => {
    setFormBeforeChanges(null);
    setIsAddressPopupTouched(false);
  };
  const lastSelectedContactRef = useRef(null);
  const [activeTab, setActiveTab] = useState("details");
  const [toast, setToast] = useState("");
  const [formErrors, setFormErrors] = useState([]);
  // Tag filter removed (not used right now); country-code filter added
  const [countryCodeFilter, setCountryCodeFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All"); // // V8 2026-12-17: All, VIP, VVIP, VIP_VVIP
  const [sourceFilter, setSourceFilter] = useState("All");
  const [familyTagInput, setFamilyTagInput] = useState("");
  const [interestInput, setInterestInput] = useState("");
  const resolvedPermissions = useMemo(
    () => ({
      ...DEFAULT_PHONEBOOK_PERMISSIONS,
      ...permissions,
      tabs: Object.fromEntries(
        PHONEBOOK_TAB_DEFINITIONS.map(({ key }) => [
          key,
          {
            ...DEFAULT_PHONEBOOK_PERMISSIONS.tabs[key],
            ...(permissions?.tabs?.[key] || {}),
          },
        ]),
      ),
    }),
    [permissions],
  );
  const visibleTabs = useMemo(
    () =>
      PHONEBOOK_TAB_DEFINITIONS.filter(
        ({ key }) =>
          tabVisibility[key] !== false &&
          resolvedPermissions.tabs[key].visible !== false &&
          !(key === "enquiries" && isAdding), // Release V8: a new contact has no enquiries yet
      ),
    [resolvedPermissions.tabs, tabVisibility, isAdding],
  );
  const canViewContactSection =
    tabVisibility.contact !== false &&
    resolvedPermissions.tabs.contact.visible !== false;
  const canCreateContact =
    resolvedPermissions.canAddContact &&
    visibleTabs.some(
      ({ key }) => key === "details" && resolvedPermissions.tabs[key].canEdit,
    );
  const canEditContactRecord =
    resolvedPermissions.canEditContact &&
    visibleTabs.some(({ key }) => resolvedPermissions.tabs[key].canEdit);
  useEffect(() => {
    if (visibleTabs.length && !visibleTabs.some(({ key }) => key === activeTab)) {
      setActiveTab(visibleTabs[0].key);
    }
  }, [activeTab, visibleTabs]);

  // Release V8 · everything the server filters on; a new object only when one of them changes
  const listQuery = useMemo(() => ({
    search,
    letter: selectedLetter,
    owner: ownerFilter,
    filters: {
      city: cityFilter,
      createdBy: createdByFilter,
      branchId: branchFilter,
      countryCode: countryCodeFilter,
      category: categoryFilter,
      sort: sortOrder === "A-Z" ? "az" : sortOrder === "Z-A" ? "za" : sortOrder,
    },
  }), [search, selectedLetter, ownerFilter, cityFilter, createdByFilter, branchFilter, countryCodeFilter, categoryFilter, sortOrder]);
  const listQueryRef = useRef(listQuery);
  listQueryRef.current = listQuery;

  // Release V8 · filter drop-down choices from the server (the list holds only the loaded pages)
  const [filterOptions, setFilterOptions] = useState({ cities: [], countryCodes: [], creators: [] });
  useEffect(() => {
    const controller = new AbortController();
    getPhoneBookFilterOptions(ownerFilter, controller.signal)
      .then((options) => setFilterOptions({
        cities: options?.cities || [],
        countryCodes: options?.countryCodes || [],
        creators: options?.creators || [], // [{ userId, name }]
      }))
      .catch(() => {});
    return () => controller.abort();
  }, [ownerFilter]);

  useEffect(() => {
    debugger;
    let active = true;
    const controller = new AbortController();
    // Wait overlay for the first page (initial load, A-Z letter); not while
    // typing a search, so the user can keep typing
    let waitOpen = false;
    const closeWait = () => {
      if (!waitOpen) return;
      waitOpen = false;
      setWaitCount((count) => Math.max(0, count - 1));
    };
    const timeout = window.setTimeout(async () => {
      setIsLoadingContacts(true);
      setContactsError("");
      if (!search.trim()) {
        waitOpen = true;
        setWaitLabel("Loading contacts...");
        setWaitCount((count) => count + 1);
      }
      try {
        debugger;
        // Release V8: only the first page; the next pages load as the user scrolls (loadMoreContacts)
        setContacts([]);
        setHasMoreContacts(false);
        loadedPageRef.current = 0;
        const firstPage = await getPhoneBookContacts(
          { ...listQuery, page: 1, pageSize: CONTACT_PAGE_SIZE },
          controller.signal,
        );
        if (!active) return;

        const cachedContacts = readCachedPhoneBookMap();
        setContacts(firstPage.items.map((lead) => mapLeadToContact(lead, cachedContacts)));
        setTotalContacts(firstPage.totalCount);
        loadedPageRef.current = 1;
        setHasMoreContacts(firstPage.items.length > 0 && firstPage.items.length < firstPage.totalCount);
        setHasLoadedContacts(true);
      } catch (error) {
        if (active && error.name !== "AbortError") {
          setContactsError(error.message || "Unable to load contacts from the CRM.");
        }
      } finally {
        closeWait();
        if (active) setIsLoadingContacts(false);
      }
    }, search.trim() ? 250 : 0);

    return () => {
      active = false;
      closeWait();
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [listQuery]);

  // Release V8: next page when the end of the list scrolls into view
  const loadMoreContacts = async () => {
    if (!hasMoreContacts || isLoadingMoreContacts) return;
    setIsLoadingMoreContacts(true);
    const queryAtStart = listQuery;
    try {
      const nextPageNumber = loadedPageRef.current + 1;
      const nextPage = await getPhoneBookContacts(
        { ...queryAtStart, page: nextPageNumber, pageSize: CONTACT_PAGE_SIZE },
      );
      if (queryAtStart !== listQueryRef.current) return; // filters changed meanwhile
      const cachedContacts = readCachedPhoneBookMap();
      loadedPageRef.current = nextPageNumber;
      setTotalContacts(nextPage.totalCount);
      setContacts((current) => {
        const known = new Set(current.map((contact) => contact.id));
        const added = nextPage.items
          .map((lead) => mapLeadToContact(lead, cachedContacts))
          .filter((contact) => !known.has(contact.id));
        const next = [...current, ...added];
        setHasMoreContacts(nextPage.items.length > 0 && next.length < nextPage.totalCount);
        return next;
      });
    } catch (error) {
      if (error.name !== "AbortError") {
        setContactsError(error.message || "Unable to load more contacts from the CRM.");
        setHasMoreContacts(false);
      }
    } finally {
      setIsLoadingMoreContacts(false);
    }
  };
  const loadMoreContactsRef = useRef(loadMoreContacts);
  loadMoreContactsRef.current = loadMoreContacts;
  useEffect(() => {
    const marker = loadMoreRef.current;
    if (!marker || !hasMoreContacts) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMoreContactsRef.current();
    }, { rootMargin: "300px" });
    observer.observe(marker);
    return () => observer.disconnect();
  }, [hasMoreContacts, contacts.length]);

  useEffect(() => {
    if (!sessionUser?.token) return undefined;
    const controller = new AbortController();
    let active = true;

    getPhoneBookBranches(sessionUser.token, controller.signal)
      .then((result) => {
        if (active) {
          setBranches(result);
          setBranchLoadError("");
        }
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setBranchLoadError(error.message || "Unable to load branches.");
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionUser?.token]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getPhoneBookCountries(controller.signal)
      .then((result) => {
        if (active) {
          const availableCountries =
            Array.isArray(result)
              ? result.filter((country) => country.mobileCode)
              : [];
          setCountries(availableCountries);
          setCountryLoadError(
            availableCountries.length
              ? ""
              : "No country dialing codes are available.",
          );
        }
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setCountryLoadError(error.message || "Unable to load countries.");
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!sessionUser?.token) {
      setEmergencyRelationsError("User authentication is required to load relationships.");
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    getPhoneBookEmergencyContactRelations(sessionUser.token, controller.signal)
      .then((result) => {
        if (active) {
          setEmergencyRelations(Array.isArray(result) ? result : []);
          setEmergencyRelationsError("");
        }
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setEmergencyRelationsError(error.message || "Unable to load relationships.");
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionUser?.token]);

  // Release V8: address types (Home, Work, Office, Other)
  useEffect(() => {
    if (!sessionUser?.token) return undefined;
    const controller = new AbortController();
    let active = true;
    getPhoneBookAddressTypes(controller.signal)
      .then((result) => {
        if (!active) return;
        setAddressTypes(Array.isArray(result) ? result : []);
        setAddressTypesError("");
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setAddressTypesError(error.message || "Unable to load address types.");
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionUser?.token]);

  //For marital status
  useEffect(() => {
    debugger;
    if (!sessionUser?.token) return undefined;
    const controller = new AbortController();
    let active = true;
    debugger;
    getPhoneBookMaritalStatus(sessionUser.token, controller.signal)
      .then((result) => {
        if (active) {
          setMaritalStatus(Array.isArray(result) ? result : []);
          setMaritalStatusLoadError("");
        }
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setMaritalStatusLoadError(
            error.message || "Unable to load marital status.",
          );
        }
      });

      

    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionUser?.token]);

  //For CompanyType inside Company details
  useEffect(() => {
    debugger;
    if (!sessionUser?.token) return undefined;
    const controller = new AbortController();
    let active = true;
    debugger;
    getPhoneBookCompanyType(sessionUser.token, controller.signal)
      .then((result) => {
        if (active) {
          setCompanyType(Array.isArray(result) ? result : []);
          setCompanyTypeLoadError("");
        }
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setCompanyTypeLoadError(
            error.message || "Unable to load company Type.",
          );
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionUser?.token]);


  useEffect(() => {
    debugger;
    if (!sessionUser?.token) return undefined;
    const controller = new AbortController();
    let active = true;
    debugger;
    getPhoneBookCustomerTypes(sessionUser.token, controller.signal)
      .then((result) => {
        if (active) {
          setCustomerTypes(Array.isArray(result) ? result : []);
          setCustomerTypeLoadError("");
        }
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setCustomerTypeLoadError(
            error.message || "Unable to load customer types.",
          );
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionUser?.token]);

  // Browser cache of local-only details. Full storage is not an error for the user
  // (contacts are saved in the CRM), so warn once in the console, no repeated toast.
  const cacheWarningShown = useRef(false);
  useEffect(() => {
    if (!hasLoadedContacts) return;
    try {
      const result = writeCachedPhoneBookContacts(contacts);
      if (result !== "full" && !cacheWarningShown.current) {
        cacheWarningShown.current = true;
        console.warn(
          result === "withoutPhotos"
            ? "Phonebook cache is full: cached without local photos."
            : "Phonebook cache is full: local details were not cached.",
        );
      }
    } catch (error) {
      if (!cacheWarningShown.current) {
        cacheWarningShown.current = true;
        console.warn("Unable to cache phonebook profile details.", error);
      }
    }
  }, [contacts, hasLoadedContacts]);

  const cities = useMemo(
    () => ["All", ...filterOptions.cities], // Release V8: every city of the user's customers (server)
    [filterOptions.cities],
  );
  // Country-code filter options: only codes present on the contacts' primary
  // phones, sorted by number, labelled with the country when the code is unique
  const countryCodeOptions = useMemo(() => {
    const codes = [...filterOptions.countryCodes]; // Release V8: from the server, not the loaded page
    return codes
      .sort((a, b) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, "")))
      .map((code) => {
        const named = countries.filter((country) => country.mobileCode === code);
        return {
          code,
          label: named.length === 1 ? `${code} ${named[0].countryName}` : code,
        };
      });
  }, [filterOptions.countryCodes, countries]);
  const sources = useMemo(
    () => [...new Set(contacts.map((contact) => contact.source).filter(Boolean))].sort(),
    [contacts],
  );
  // Release V8: search, city, branch, country code, category and sort are applied by the server
  // (the list loads page by page); only the old browser-only "source" is filtered here.
  const filteredContacts = useMemo(
    () => (sourceFilter === "All" ? contacts : contacts.filter((c) => c.source === sourceFilter)),
    [contacts, sourceFilter],
  );
  // eslint-disable-next-line no-unused-vars
  const filteredContactsBeforeV8 = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => {
        const haystack = [
          getFullName(c),
          c.company,
          c.familyName,
          (c.addresses?.find((a) => a.isPrimary && a.city) || c.primaryAddress)
            ?.city,
          c.source,
          c.assignedAgent,
          c.companyDetails?.gstNumber,
          c.phones?.map((p) => p.number).join(" "),
          c.phones?.map((p) => p.countryCode).join(" "),
          c.emails?.map((e) => e.email).join(" "),
        ]
          .join(" ")
          .toLowerCase();
        return (
          (!q || haystack.includes(q)) &&
          (cityFilter === "All" ||
            (
              c.addresses?.find((a) => a.isPrimary && a.city) ||
              c.primaryAddress
            )?.city === cityFilter) &&
          (branchFilter === "All" || String(c.homeBranchId ?? "") === branchFilter) &&
          (sourceFilter === "All" || c.source === sourceFilter) &&
          (countryCodeFilter === "All" ||
            firstPhoneDetails(c)?.countryCode?.trim() === countryCodeFilter) &&
          matchesCategoryFilter(categoryFilter, getCustomerTypeName(customerTypes, c.customerType))
        );
      })
      .sort((a, b) => {
        if (sortOrder === "recent") {
          return (
            new Date(b.lastContactedAt || 0).getTime() -
            new Date(a.lastContactedAt || 0).getTime()
          );
        }
        // Sort on the same "Last, First" label the list shows
        return sortOrder === "A-Z"
          ? getListName(a).localeCompare(getListName(b))
          : getListName(b).localeCompare(getListName(a));
      });
  }, [contacts, search, cityFilter, branchFilter, sortOrder, sourceFilter, countryCodeFilter, categoryFilter, customerTypes]);

  // How many filters are narrowing the list (search, dropdowns, A-Z letter)
  const activeFilterCount = [
    search.trim(),
    cityFilter !== "All",
    createdByFilter !== "All",
    branchFilter !== "All",
    countryCodeFilter !== "All",
    categoryFilter !== "All",
    sourceFilter !== "All",
    selectedLetter,
  ].filter(Boolean).length;
  const clearAllFilters = () => {
    setSearch("");
    setCityFilter("All");
    setCreatedByFilter("All");
    setBranchFilter("All");
    setCountryCodeFilter("All");
    setCategoryFilter("All");
    setSourceFilter("All");
    setSelectedLetter("");
  };

  const selectedContact =
    isAdding
      ? null
      : contacts.find((contact) => contact.id === selectedContactId) ||
      // Release V8: a search or filter that hides the open contact must not drop its unsaved changes
      (hasUnsavedChanges && lastSelectedContactRef.current) ||
      filteredContacts[0] ||
      null;
  lastSelectedContactRef.current = selectedContact;
  // Release V8: Enquiries tab count from the list row until the tab itself loads
  const listEnquiryCount = Array.isArray(selectedContact?.enquiryCounts)
    ? selectedContact.enquiryCounts.reduce((total, item) => total + (item.count || 0), 0)
    : null;
  useEffect(() => { setEnquiryCount(null); }, [selectedContact?.id]);
  const selectedPhone =
    form.phones?.find((phone) => phone.type === "Primary" && phone.number) ||
    form.phones?.find((phone) => phone.number) ||
    null;
  const selectedEmail =
    form.emails?.find((email) => email.type === "Primary" && email.email) ||
    form.emails?.find((email) => email.email) ||
    null;

  useEffect(() => {
    if (selectedContact?.id && selectedContact.id !== selectedContactId) {
      setSelectedContactId(selectedContact.id);
    }
  }, [selectedContact, selectedContactId]);
  useEffect(() => {
    if (
      !isAdding &&
      selectedContact &&
      selectedContact.id !== editingId
    ) {
      setEditingId(selectedContact.id);
      setForm(createContactForm(selectedContact));
      setFormErrors([]);
      setPhoneMatches({});
    }
  }, [editingId, isAdding, selectedContact, selectedContactId]);

  const selectedContactIdForGrid = selectedContact?.id;

  // Release V8 · enquiry summary (creator, first/last enquiry, status per vertical) of the open contact
  const [enquirySummary, setEnquirySummary] = useState(null);
  const [enquiryCount, setEnquiryCount] = useState(null); // Enquiries tab title (once the tab has loaded)
  useEffect(() => {
    setEnquirySummary(null);
    if (isAdding || !selectedContactIdForGrid || !/^\d+$/.test(selectedContactIdForGrid)) return undefined;
    const controller = new AbortController();
    getCustomerEnquirySummary(selectedContactIdForGrid, controller.signal)
      .then((summary) => setEnquirySummary(summary || null))
      .catch(() => setEnquirySummary(null));
    return () => controller.abort();
  }, [selectedContactIdForGrid, isAdding]);
  useEffect(() => {
    debugger;
    if (isAdding || !selectedContactIdForGrid || !/^\d+$/.test(selectedContactIdForGrid)) return undefined;
    let active = true;
    const controller = new AbortController();
    const leadId = selectedContactIdForGrid;

    setEmergencyContactsLoadedId("");
    setEmergencyContactsLoadError("");
    // Wait overlay until both detail calls have finished
    let pendingCalls = sessionUser?.token ? 2 : 1;
    let waitOpen = true;
    const closeWait = () => {
      if (!waitOpen) return;
      waitOpen = false;
      setWaitCount((count) => Math.max(0, count - 1));
    };
    const callDone = () => {
      pendingCalls -= 1;
      if (pendingCalls <= 0) closeWait();
    };
    setWaitLabel("Loading contact details...");
    setWaitCount((count) => count + 1);
    getPhoneBookContactGrid(leadId, controller.signal)
      .then((rows) => {
        if (!active) return;
        const methods = mapGridRowsToMethods(rows);
        setForm((current) => ({
          ...current,
          id: leadId,
          ...methods,
        }));
        setContacts((current) =>
          current.map((contact) =>
            contact.id === leadId ? { ...contact, ...methods } : contact,
          ),
        );
      })
      .catch((error) => {
        if (active && error.name !== "AbortError") {
          setToast(error.message || "Unable to load phone and email details.");
        }
      })
      .finally(callDone);

    if (!sessionUser?.token) {
      setEmergencyContactsLoadError("User authentication is required to load emergency contacts.");
    } else {
      getPhoneBookEmergencyContacts(leadId, sessionUser.token, controller.signal)
        .then((rows) => {
          if (!active) return;
          setForm((current) => ({
            ...current,
            emergencyContacts: rows?.length
              ? rows.map((row) => ({ ...row }))
              : [createBlankEmergencyContact()],
          }));
          setEmergencyContactsLoadedId(leadId);
          setEmergencyContactsLoadError("");
        })
        .catch((error) => {
          if (active && error.name !== "AbortError") {
            setEmergencyContactsLoadError(
              error.message || "Unable to load emergency contacts.",
            );
          }
        })
        .finally(callDone);
    }

    return () => {
      active = false;
      closeWait();
      controller.abort();
    };
  }, [selectedContactIdForGrid, isAdding, sessionUser?.token]);

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const openAdd = () => {
    const firstEditableTab = visibleTabs.find(
      ({ key }) => resolvedPermissions.tabs[key].canEdit,
    );
    if (
      !canCreateContact
    ) return;
    setIsAdding(true);
    forgetChanges();
    setSelectedContactId(null);
    setEditingId(null);
    setFormErrors([]);
    setPhoneMatches({});
    setEmergencyContactsLoadedId("");
    setEmergencyContactsLoadError("");
    setActiveTab(firstEditableTab?.key || "details");
    setForm({
      ...emptyContact,
      id: "",
      customerType: getDefaultCustomerTypeId(customerTypes),
      phones: [{ type: "Primary", number: "", whatsapp: false }],
      emails: [{ type: "Primary", email: "" }],
      emergencyContacts: [createBlankEmergencyContact()],
      familyMembers: [],
      addresses: [
        {
          id: `address_${Date.now()}`,
          ...blankAddress("Home"),
          isPrimary: true,
        },
      ],
      // companyDetails: { ...emptyContact.companyDetails },
         companyDetails: blankCompanyDetails(),
      passport: { ...emptyContact.passport },
      visas: [],
      travelHistory: [],
      interests: [],
      familyTags: [],
      emergencyContact: { ...emptyContact.emergencyContact },
      primaryAddress: blankAddress("Home"),
      officeAddress: blankAddress("Office"),
    });
    setFamilyTagInput("");
    setInterestInput("");
    setActiveTab(firstEditableTab?.key || "details");
  };
  // If the customer categories arrive after "Add contact" was opened, still default to General
  useEffect(() => {
    if (!isAdding) return;
    const generalId = getDefaultCustomerTypeId(customerTypes);
    if (!generalId) return;
    setForm((current) =>
      current.customerType === "" || current.customerType === null || current.customerType === undefined
        ? { ...current, customerType: generalId }
        : current,
    );
  }, [isAdding, customerTypes]);
  const openEdit = (contact) => {
    forgetChanges();
    setIsAdding(false);
    setSelectedContactId(contact.id);
    setEditingId(contact.id);
    setForm(createContactForm(contact));
    setFamilyTagInput("");
    setInterestInput("");
    setFormErrors([]);
    setPhoneMatches({});
    setEmergencyContactsLoadError("");
    // Release V8: stay on the tab the user chose (the visibleTabs check moves to the first tab if it is not shown)
    setActiveTab((current) => current || visibleTabs[0]?.key || "details");
  };
  const cancelEditing = () => {
    setFormErrors([]);
    if (isAdding) {
      setIsAdding(false);
      setEditingId(null);
      setSelectedContactId(contacts[0]?.id || null);
      if (contacts[0]) openEdit(contacts[0]);
      return;
    }
    if (selectedContact) openEdit(selectedContact);
  };
  const setValue = (key, value) => {
    setFormErrors((current) =>
      current.filter((error) => error.field !== key),
    );
    updateForm((current) => ({ ...current, [key]: value }));
  };
  const hasFieldError = (field) =>
    formErrors.some((error) => error.field === field);
  const getFieldError = (field) =>
    formErrors.find((error) => error.field === field)?.message || "";
  // every change by the user goes through here (data loaded from the CRM uses setForm)
  const updateForm = (updater) => {
    setFormBeforeChanges((current) => current ?? form);
    setForm(updater);
  };
  const setCompanyDetail = (field, value) =>
    updateForm((current) => ({
      ...current,
      companyDetails: { ...current.companyDetails, [field]: value },
    }));
  const setPassportDetail = (field, value) =>
    updateForm((current) => ({
      ...current,
      passport: { ...current.passport, [field]: value },
    }));
  const setEmergencyDetail = (field, value) =>
    updateForm((current) => ({
      ...current,
      emergencyContact: { ...current.emergencyContact, [field]: value },
    }));
  const setFamilyMemberEmergency = (memberIndex) =>
    updateForm((current) => ({
      ...current,
      familyMembers: current.familyMembers.map((member, index) => ({
        ...member,
        emergency: index === memberIndex,
      })),
    }));
  const handlePhotoUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("Please select an image file.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setValue("photo", String(reader.result || ""));
    reader.readAsDataURL(file);
  };
  const requestDuplicateConfirmation = (message) =>
    new Promise((resolve) => {
      duplicateConfirmationResolver.current = resolve;
      setDuplicateConfirmation(message);
    });
  const resolveDuplicateConfirmation = (overwrite) => {
    const resolve = duplicateConfirmationResolver.current;
    duplicateConfirmationResolver.current = null;
    setDuplicateConfirmation(null);
    resolve?.(overwrite);
  };
  const savePendingImportReport = async () => {
    if (!pendingImportReport) return;
    try {
      if (typeof window.showSaveFilePicker === "function") {
        const fileHandle = await window.showSaveFilePicker({
          suggestedName: pendingImportReport.filename,
          types: [
            {
              description: "Excel workbook",
              accept: {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
                  [".xlsx"],
              },
            },
          ],
        });
        const writable = await fileHandle.createWritable();
        await writable.write(pendingImportReport.buffer);
        await writable.close();
      } else {
        downloadWorkbook(
          pendingImportReport.buffer,
          pendingImportReport.filename,
        );
      }
      setPendingImportReport(null);
    } catch (error) {
      if (error.name !== "AbortError") {
        showMessage(
          error.message || "Unable to save the import report.",
          MESSAGE_TYPES.ERROR,
        );
      }
    }
  };
  const checkPhoneMatches = async (type) => {
    const phone = form.phones?.find((item) => item.type === type);
    if (!phone?.number?.trim() || !phone.countryCode?.trim()) {
      setPhoneMatches((current) => ({ ...current, [type]: [] }));
      return;
    }

    try {
      const matches = await findPhoneBookMatches(
        phone.number.trim(),
        phone.countryCode.trim(),
        editingId ? Number(editingId) : undefined,
      );
      setPhoneMatches((current) => ({
        ...current,
        [type]: (Array.isArray(matches) ? matches : []).filter((match) =>
          isSamePhonePair(match, phone.number, phone.countryCode),
        ),
      }));
    } catch (error) {
      notify(error.message || "Unable to check for duplicate phone numbers.");
    }
  };
  const updatePhoneValue = (type, field, value) => {
    setPhoneMatches((current) => ({ ...current, [type]: [] }));
    const errorField = field === "number"
      ? type === "Primary" ? "primaryPhone" : `phoneNumber-${type}`
      : field === "countryCode"
        ? type === "Primary"
          ? "primaryCountryCode"
          : `phoneCountryCode-${type}`
        : null;
    if (errorField) {
      setFormErrors((current) =>
        current.filter((error) => error.field !== errorField),
      );
    }
    const items = form.phones || [];
    const current = items.find((item) => item.type === type) || { type };
    updateForm((formValue) => ({
      ...formValue,
      phones: [
        ...items.filter((item) => item.type !== type),
        { ...current, [field]: value },
      ],
    }));
  };
  const addTagValue = (field, value, clearInput) => {
    const cleanValue = value.trim();
    if (!cleanValue) return;
    updateForm((current) => ({
      ...current,
      [field]: [...new Set([...(current[field] || []), cleanValue])],
    }));
    clearInput("");
  };
  const setAddressItem = (index, field, value) =>
    updateForm((current) => ({
      ...current,
      addresses: current.addresses.map((a, i) =>
        i === index
          ? {
            ...a,
            [field]: value,
            ...(field === "isPrimary" && value ? {} : {}),
          }
          : field === "isPrimary" && value
            ? { ...a, isPrimary: false }
            : a,
      ),
    }));
  const addAddress = () =>
    updateForm((current) => ({
      ...current,
      addresses: [
        ...current.addresses,
        {
          id: `address_${Date.now()}`,
          ...blankAddress("Other"),
          isPrimary: current.addresses.length === 0,
        },
      ],
    }));
  const removeAddress = (index) =>
    updateForm((current) => {
      const addresses = current.addresses.filter((_, i) => i !== index);
      if (addresses.length && !addresses.some((a) => a.isPrimary))
        addresses[0].isPrimary = true;
      return { ...current, addresses };
    });
  // Address panel (Personal details tab): replaces the address list and copies
  // the primary address's City and Area to the contact, which are saved to the CRM.
  const setAddresses = (addresses) =>
    updateForm((current) => {
      const primary = withoutRemovedAddresses(addresses).find((a) => a.isPrimary);
      return {
        ...current,
        addresses,
        city: primary?.city || "",
        area: primary?.area || "",
      };
    });
  // Release V8: the address popup saves to the CRM at once (only the addresses; other unsaved changes on
  // the form stay as they are). A new contact does not exist yet: its addresses go with the contact's Save.
  // Returns false when they could not be saved, so the popup stays open with what was typed.
  const saveAddresses = async (addresses) => {
    if (isAdding || !editingId) {
      setAddresses(addresses);
      return true;
    }
    const contactId = editingId;
    beginWait("Saving addresses...");
    try {
      const types = addressTypes.length ? addressTypes : await getPhoneBookAddressTypes();
      if (!types?.length) throw new Error("Address types could not be loaded. Please try again.");
      // addresses marked as removed stay in the CRM until the contact is saved
      const { toSave, onlyOnForm } = splitAddressesToSaveNow(addresses);
      const removedIds = new Set(addresses.filter((a) => a.removed).map((a) => String(a.id)));
      const saved = await saveCustomerAddresses(Number(contactId), buildAddressesPayload({ addresses: toSave }, types));
      const fields = savedAddressFields(saved);
      fields.city = fields.primaryAddress.city || "";
      fields.area = fields.primaryAddress.area || "";
      const formAddresses = [
        ...fields.addresses.map((a) => (removedIds.has(String(a.id)) ? { ...a, removed: true } : a)),
        ...onlyOnForm,
      ];
      const formPrimary = withoutRemovedAddresses(formAddresses).find((a) => a.isPrimary);
      const formFields = {
        ...fields, addresses: formAddresses, city: formPrimary?.city || "", area: formPrimary?.area || "",
      };
      fields.addresses = [...fields.addresses, ...onlyOnForm.map((a) => ({ ...a, removed: false }))];
      setForm((current) => (String(current.id) === String(contactId) ? { ...current, ...formFields } : current));
      // these addresses are saved now: only the other changes still count as unsaved
      setFormBeforeChanges((current) => current && { ...current, addresses: fields.addresses });
      setContacts((current) =>
        current.map((contact) => (contact.id === contactId ? { ...contact, ...fields } : contact)));
      notify("Addresses saved.");
      return true;
    } catch (error) {
      showMessage(error.message || "Unable to save the addresses.", MESSAGE_TYPES.ERROR);
      return false;
    } finally {
      endWait();
    }
  };
  const setArrayItem = (key, index, field, value) =>
    updateForm((current) => ({
      ...current,
      [key]: current[key].map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    }));
  const addArrayItem = (key, item) =>
    updateForm((current) => ({ ...current, [key]: [...current[key], item] }));
  const removeArrayItem = (key, index) =>
    updateForm((current) => ({
      ...current,
      [key]: current[key].filter((_, i) => i !== index),
    }));
  const updateEmergencyContactValue = (index, field, value) => {
    const errorField = `emergencyContacts[${index}].${field}`;
    setFormErrors((current) =>
      current.filter((error) =>
        error.field !== errorField &&
        error.field !== "emergencyContacts",
      ),
    );
    setArrayItem("emergencyContacts", index, field, value);
  };
  const addEmergencyContact = () => {
    updateForm((current) => ({
      ...current,
      emergencyContacts: [
        ...(current.emergencyContacts || []),
        createBlankEmergencyContact(),
      ],
    }));
    setFormErrors((current) =>
      current.filter((error) => error.section !== "emergency"),
    );
  };
  const removeEmergencyContact = (index) => {
    updateForm((current) => ({
      ...current,
      emergencyContacts: (current.emergencyContacts || []).filter(
        (_, rowIndex) => rowIndex !== index,
      ),
    }));
    setFormErrors((current) =>
      current.filter((error) => error.section !== "emergency"),
    );
  };
  const saveContact = async (event) => {
    debugger;
    event.preventDefault();
    const hasEditableSection =
      visibleTabs.some(({ key }) => resolvedPermissions.tabs[key].canEdit) ||
      (canViewContactSection && resolvedPermissions.tabs.contact.canEdit);
    if (
      (editingId && !canEditContactRecord) ||
      (!editingId && !canCreateContact) ||
      !hasEditableSection
    ) {
      return;
    }
    const originalContact = editingId
      ? contacts.find((contact) => contact.id === editingId) || selectedContact // hidden by a search
      : null;
    const editableTabs = new Set(
      visibleTabs
        .filter(({ key }) => resolvedPermissions.tabs[key].canEdit)
        .map(({ key }) => key),
    );
    const errors = validateContact(form, originalContact, editableTabs);
    if (errors.length) {
      setFormErrors(errors);
      const firstVisibleError = errors.find(({ tab }) =>
        visibleTabs.some((visibleTab) => visibleTab.key === tab),
      );
      if (firstVisibleError) setActiveTab(firstVisibleError.tab);
      showMessage(
        errors.map((error) => error.message).join("\n"),
        MESSAGE_TYPES.WARNING,
      );
      return;
    }
    if (editingId && emergencyContactsLoadedId !== editingId) {
      const message = emergencyContactsLoadError ||
        "Emergency contacts are still loading. Try saving again shortly.";
      setFormErrors([{
        tab: canViewContactSection ? "contact" : "details",
        section: "emergency",
        field: "emergencyContacts",
        message,
      }]);
      setActiveTab(canViewContactSection ? "contact" : "details");
      showMessage(message, MESSAGE_TYPES.WARNING);
      return;
    }
    const addresses = withoutRemovedAddresses(form.addresses).map((a) => ({ ...a })); // Release V8
    if (addresses.length && !addresses.some((a) => a.isPrimary))
      addresses[0].isPrimary = true;
    const primaryAddress =
      addresses.find((a) => a.isPrimary) || blankAddress("Home");
    const officeAddress =
      addresses.find((a) => a.addressType === "Office") ||
      blankAddress("Office");
    let cleaned = {
      ...form,
      id: editingId || `contact_${Date.now()}`,
      firstName: form.firstName.trim(),
      middleName: (form.middleName || "").trim(),
      lastName: form.lastName.trim(),
      phones: form.phones
        .map((phone) => ({ ...phone, number: (phone.number || "").trim() }))
        .filter((phone) => phone.number),
      emails: form.emails
        .map((email) => ({ ...email, email: (email.email || "").trim() }))
        .filter((email) => email.email),
      addresses,
      primaryAddress,
      officeAddress,
      anniversaryDate: anniversaryToSave(maritalStatus, form),
    };
    beginWait(editingId ? "Updating lead..." : "Saving lead...");
    try {
       const companyDetails = buildCompanyDetailsPayload(cleaned);  
      // Release V8: the types are needed to save; load them again if they did not load with the page
      const typesForSave = addressTypes.length ? addressTypes : await getPhoneBookAddressTypes();
      if (!typesForSave?.length) throw new Error("Address types could not be loaded. Please try again.");
      if (!addressTypes.length) setAddressTypes(typesForSave);
      const addressesPayload = buildAddressesPayload(cleaned, typesForSave);
      if (isAdding) {
        const primaryPhone = cleaned.phones.find((phone) => phone.type === "Primary");
        const primaryEmailValue =
          cleaned.emails.find((email) => email.type === "Primary")?.email || null;
        const created = await createPhoneBookContact({
          firstName: cleaned.firstName,
          middleName: cleaned.middleName,
          lastName: cleaned.lastName,
          title: cleaned.prefix,
          phone: primaryPhone?.number || null,
          countryCode: primaryPhone?.countryCode || null,
          email: primaryEmailValue,
          gender: cleaned.gender || "Not Specified",
          birthDate: cleaned.dateOfBirth || null,
          homeBranchId: cleaned.homeBranchId ? Number(cleaned.homeBranchId) : null,
          customerType: cleaned.customerType ? Number(cleaned.customerType) : null,
          companyName: cleaned.company || "",
          designation: cleaned.designation || "",
          industry: cleaned.industry || "",
          department: cleaned.department || "",
          customerSince: cleaned.customerSince || null,
          anniversaryDate: cleaned.anniversaryDate || null, // LAYOUT 2026-12-16
          city: cleaned.city || "",
          area: cleaned.area || "",
          maritalStatus: cleaned.maritalStatus ? Number(cleaned.maritalStatus) : null,
          companyDetails,
          addresses: addressesPayload, // Release V8: array, saved in dbo.LeadAddress
          createdBy_UserID : sessionUser?.user.userId,
          contactRows: mapFormToGridRows(cleaned),
        });
        cleaned = {
          ...cleaned,
          id: String(created.leadId),
          prefix: created.title || "",
          firstName: created.firstName,
          middleName: created.middleName || "",
          lastName: created.lastName,
          gender: created.gender || "",
          dateOfBirth: created.birthDate || "",
          homeBranchId: created.homeBranchId ?? "",
          customerType: created.customerType ?? "",
          company: created.companyName || "",
          designation: created.designation || "",
          industry: created.industry || "",
          department: created.department || "",
          customerSince: created.customerSince || "",
          anniversaryDate: created.anniversaryDate || cleaned.anniversaryDate || "", // LAYOUT 2026-12-16
          city: created.city || "",
          area: created.area || "",
          maritalStatus: created.maritalStatus ?? cleaned.maritalStatus ?? "",
          phones: [{
            type: "Primary",
            number: created.phone || "",
            countryCode: created.countryCode || "",
            whatsapp: !!created.isWhatsApp,
          }],
          emails: [{ type: "Primary", email: created.email || "" }],
          ...savedAddressFields(created.addresses),
        };
        setTotalContacts((count) => count + 1);
      } else {
        debugger;
        const savedContact = await savePhoneBookContactGrid(
          Number(editingId),
          {
            firstName: cleaned.firstName,
            middleName: cleaned.middleName,
            lastName: cleaned.lastName,
            title: cleaned.prefix,
            gender: cleaned.gender,
            birthDate: cleaned.dateOfBirth || null,
            homeBranchId: cleaned.homeBranchId ? Number(cleaned.homeBranchId) : null,
            customerType: cleaned.customerType ? Number(cleaned.customerType) : null,
            companyName: cleaned.company || "",
            designation: cleaned.designation || "",
            industry: cleaned.industry || "",
            department: cleaned.department || "",
            customerSince: cleaned.customerSince || null,
            anniversaryDate: cleaned.anniversaryDate || null, // LAYOUT 2026-12-16
            city: cleaned.city || "",
            area: cleaned.area || "",
            maritalStatus: cleaned.maritalStatus ? Number(cleaned.maritalStatus) : null,
            companyDetails,
            addresses: addressesPayload, // Release V8: array, saved in dbo.LeadAddress
            updatedBy_UserID : sessionUser?.user.userId,
            rows: mapFormToGridRows(cleaned),
          },
        );
        cleaned = {
          ...cleaned,
          ...mapGridRowsToMethods(savedContact.rows),
          ...savedAddressFields(savedContact.addresses),
        };
      }
      // Release V8: the form gets the saved ids, so the next save updates these addresses
      const { addresses: savedAddresses, primaryAddress: savedPrimary, officeAddress: savedOffice } = cleaned;
      setForm((current) => ({
        ...current,
        addresses: savedAddresses,
        primaryAddress: savedPrimary,
        officeAddress: savedOffice,
      }));

      const savedEmergencyContacts = await savePhoneBookEmergencyContacts(
        Number(cleaned.id),
        cleaned.emergencyContacts || [],
        sessionUser?.token,
      );
      cleaned = {
        ...cleaned,
        emergencyContacts: savedEmergencyContacts?.length
          ? savedEmergencyContacts.map((row) => ({ ...row }))
          : [createBlankEmergencyContact()],
      };

      setContacts((current) =>
        editingId
          ? current.map((c) => (c.id === editingId ? cleaned : c))
          : [...current, cleaned],
      );
      forgetChanges();
      setIsAdding(false);
      setEditingId(cleaned.id);
      setSelectedContactId(cleaned.id);
      setFormErrors([]);
      const savedName = [cleaned.prefix, cleaned.firstName, cleaned.lastName]
        .filter(Boolean)
        .join(" ");
      showMessage(
        editingId
          ? `Lead "${savedName}" updated successfully.`
          : `Lead "${savedName}" saved successfully.`,
        MESSAGE_TYPES.INFO,
      );
    } catch (error) {
      const validationErrors = getApiValidationErrors(error);
      if (validationErrors.length) {
        setFormErrors(validationErrors);
        const firstVisibleError = validationErrors.find(({ tab }) =>
          visibleTabs.some((visibleTab) => visibleTab.key === tab),
        );
        if (firstVisibleError) setActiveTab(firstVisibleError.tab);
      }
      showMessage(
        validationErrors.length
          ? validationErrors.map((validationError) => validationError.message).join("\n")
          : error.message || "Unable to save this contact.",
        validationErrors.length ? MESSAGE_TYPES.WARNING : MESSAGE_TYPES.ERROR,
      );
    } finally {
      endWait();
    }
  };
  const exportContacts = async () => {
    debugger;
    if (!resolvedPermissions.canExportContacts) return;
    beginWait("Exporting contacts...");
    try {
      const freshLookups = await loadFreshPhoneBookLookups(sessionUser?.token);
      let totalCount = 0;
      const allLeads = [];
      const pageSize = 200;
      let page = 1;
      do {
        debugger;
        const result = await getPhoneBookContacts({ page, pageSize });
        if (page === 1) totalCount = result.totalCount;
        if (!result.items?.length) break;
        allLeads.push(...result.items);
        page += 1;
      } while (allLeads.length < totalCount);
      if (allLeads.length < totalCount) {
        throw new Error("The CRM returned fewer contacts than expected; no partial workbook was exported.");
      }

      const cachedContacts = readCachedPhoneBookMap();
      const allContacts = allLeads.map((lead) => mapLeadToContact(lead, cachedContacts));
      const rows = [];
      for (let start = 0; start < allContacts.length; start += 10) {
        const batch = allContacts.slice(start, start + 10);
        const batchRows = await Promise.all(batch.map(async (contact) => {
          const [gridRows, emergencyRows] = await Promise.all([
            getPhoneBookContactGrid(Number(contact.id)),
            getPhoneBookEmergencyContacts(Number(contact.id), sessionUser?.token),
          ]);
          return phoneBookWorkbookRow(
            contact,
            Array.isArray(gridRows) ? gridRows : [],
            Array.isArray(emergencyRows) ? emergencyRows : [],
            freshLookups.branches,
            freshLookups.customerTypes,
            freshLookups.relationships,
            freshLookups.maritalStatuses,
            freshLookups.companyType,
          );
        }));
        rows.push(...batchRows);
      }
      const workbook = await buildPhoneBookWorkbook(
        rows,
        createPhoneBookLookups({
          countries: freshLookups.countries,
          branches: freshLookups.branches,
          customerTypes: freshLookups.customerTypes,
          companyTypes: freshLookups.companyType,
          maritalStatuses: freshLookups.maritalStatuses,
          relationships: freshLookups.relationships,
          cityAreas: phoneBookCityAreas,
        }),
      );
      //to export Excel 
      downloadWorkbook(workbook, "girikand-phonebook-contacts.xlsx");
      notify("Phonebook exported to Excel.");
    } catch (error) {
      showMessage(
        error.message || "Unable to export the complete phonebook.",
        MESSAGE_TYPES.ERROR,
      );
    } finally {
      endWait();
    }
  };
  const downloadImportTemplate = async () => {
    if (!resolvedPermissions.canImportContacts) return;
    beginWait("Preparing template...");
    try {
      const freshLookups = await loadFreshPhoneBookLookups(sessionUser?.token);
      const workbook = await buildPhoneBookWorkbook(
        [],
        createPhoneBookLookups({
          countries: freshLookups.countries,
          branches: freshLookups.branches,
          customerTypes: freshLookups.customerTypes,
          companyTypes: freshLookups.companyType,
          maritalStatuses: freshLookups.maritalStatuses,
          relationships: freshLookups.relationships,
          cityAreas: phoneBookCityAreas,
        }),
      );
      downloadWorkbook(workbook, "girikand-phonebook-import-template.xlsx");
    } catch (error) {
      showMessage(
        error.message || "Unable to create the phonebook import template.",
        MESSAGE_TYPES.ERROR,
      );
    } finally {
      endWait();
    }
  };
  const importContacts = async (event) => {
    if (!resolvedPermissions.canImportContacts) return;
    const file = event.target.files?.[0];
    if (!file) return;
    const fileInput = event.target;
    beginWait("Importing contacts...");
    try {
      const freshLookups = await loadFreshPhoneBookLookups(sessionUser?.token);
      const records = await parsePhoneBookWorkbook(await file.arrayBuffer());
      if (!records.length) throw new Error("The workbook has no contact rows to import.");

      const importedContacts = [];
      const failures = [];
      let createdCount = 0;
      let duplicatePolicy = null;
      const branchById = new Map(freshLookups.branches.map((branch) => [
        String(branch.id ?? branch.Id),
        branch,
      ]));
      const makePayload = (contact) => ({
        isImport: true, // Release V8: only imports may set Customer since (or leave it blank)
        firstName: contact.firstName.trim(),
        middleName: contact.middleName.trim(),
        lastName: contact.lastName.trim(),
        title: contact.prefix,
        gender: contact.gender,
        birthDate: contact.dateOfBirth || null,
        homeBranchId: Number(contact.homeBranchId),
        customerType: contact.customerType == null ? null : Number(contact.customerType),
        companyName: contact.company || "",
        designation: contact.designation || "",
        industry: contact.industry || "",
        department: contact.department || "",
        customerSince: contact.customerSince || null,
        anniversaryDate: contact.anniversaryDate || null, // LAYOUT 2026-12-16
        city: contact.city || "",
        area: contact.area || "",
        maritalStatus: contact.maritalStatus == null || contact.maritalStatus === ""
          ? null
          : Number(contact.maritalStatus),
      });
      const makeCompanyDetailsPayload = (contact) =>
        buildCompanyDetailsPayload(contact).map((company) => ({
          ...company,
          companyType: company.companyType ? Number(company.companyType) : null,
        }));

      for (const { sourceRow, sourceSheet, values } of records) {
        let contact;
        let savedLead = null;
        let leadId = null;
        let wasCreated = false;
        let emergencyContactsBeforeImport = [];
        try {
          contact = mapPhoneBookWorkbookValues(values, {
            branches: freshLookups.branches,
            countries: freshLookups.countries,
            customerTypes: freshLookups.customerTypes,
            companyTypes: freshLookups.companyType,
            maritalStatuses: freshLookups.maritalStatuses,
            relationships: freshLookups.relationships,
            cityAreas: phoneBookCityAreas,
          });
          contact.homeBranchId = branchById.get(String(contact.homeBranchId))?.id ??
            branchById.get(String(contact.homeBranchId))?.Id;
          if (!contact.homeBranchId) throw new Error("The selected home branch is no longer available.");

          const primary = contact.phones.find((phone) => phone.type === "Primary");
          const matches = await findPhoneBookMatches(primary.number, primary.countryCode);
          const primaryMatches = (Array.isArray(matches) ? matches : []).filter(
            (match) =>
              String(match.matchedOn || match.MatchedOn || "").toUpperCase() ===
                "PRIMARY" &&
              isSamePhonePair(match, primary.number, primary.countryCode),
          );
          if (primaryMatches.length > 1) {
            failures.push({
              type: "duplicate",
              sourceRow,
              sourceSheet,
              values,
              name: `${contact.firstName} ${contact.lastName}`,
              phone: `${primary.countryCode} ${primary.number}`,
              result: "Skipped — ambiguous duplicate primary phone",
              message: "The primary phone matches more than one existing lead; no lead was changed.",
            });
            continue;
          }

          let savedRows;
          if (primaryMatches.length === 1) {
            const match = primaryMatches[0];
            leadId = match.leadId ?? match.LeadId ?? match.leadID ?? match.LeadID ?? match.id;
            if (leadId == null) throw new Error("Duplicate lookup returned no lead ID; the row was not imported.");
            const existingName = [
              match.title || match.Title,
              match.firstName || match.FirstName,
              match.lastName || match.LastName,
            ].filter(Boolean).join(" ");
            const duplicateName =
              match.fullName || match.FullName || existingName;
            if (duplicatePolicy === null) {
              // Take the overlay off while the Yes/No question is on screen
              endWait();
              const overwrite = await requestDuplicateConfirmation(
                `Primary phone ${primary.countryCode} ${primary.number} already belongs to ${duplicateName || `lead ${leadId}`}.\n\nThis decision applies to all duplicate primary phones in this workbook. Choose Yes to overwrite all matching leads, or No to skip all duplicate rows.`,
              );
              beginWait("Importing contacts...");
              duplicatePolicy = overwrite ? "overwrite" : "skip";
            }
            if (duplicatePolicy === "skip") {
              failures.push({
                type: "duplicate",
                sourceRow,
                sourceSheet,
                values,
                name: `${contact.firstName} ${contact.lastName}`,
                phone: `${primary.countryCode} ${primary.number}`,
                result: "Skipped — duplicate primary phone",
                message: `Primary phone already belongs to ${duplicateName || `lead ${leadId}`}; existing lead was left unchanged.`,
              });
              continue;
            }
            emergencyContactsBeforeImport = await getPhoneBookEmergencyContacts(
              Number(leadId),
              sessionUser?.token,
            );
            // Release V8: no address list is sent; the API puts City / Area on the primary address
            const savedContact = await savePhoneBookContactGrid(Number(leadId), {
              ...makePayload(contact),
              companyDetails: makeCompanyDetailsPayload(contact),
              rows: mapFormToGridRows(contact),
            });
            savedRows = savedContact.rows;
            savedLead = { ...match, addresses: savedContact.addresses };
          } else {
            savedLead = await createPhoneBookContact({
              ...makePayload(contact),
              phone: primary.number,
              countryCode: primary.countryCode,
              // Blank email must go as null: the API's [EmailAddress] rejects ""
              email: contact.emails.find((email) => email.type === "Primary")?.email || null,
              isWhatsApp: primary.whatsapp,
              customerType: contact.customerType,
              // API property is CompanyDetails (was sent as "companies" and dropped)
              companyDetails: makeCompanyDetailsPayload(contact),
              contactRows: mapFormToGridRows(contact),
              // Logged-in user of this tab creates the imported lead
              createdBy_UserID: sessionUser?.user?.userId,
            });
            leadId = savedLead.leadId ?? savedLead.LeadId ?? savedLead.leadID ?? savedLead.LeadID ?? savedLead.id;
            wasCreated = true;
            if (leadId == null) throw new Error("The create response did not include the new lead ID.");
            savedRows = await getPhoneBookContactGrid(Number(leadId));
          }

          const savedEmergencyContacts = await savePhoneBookEmergencyContacts(
            Number(leadId),
            contact.emergencyContacts,
            sessionUser?.token,
          );
          const leadForContact = {
            ...savedLead,
            leadId,
            title: contact.prefix,
            firstName: contact.firstName,
            middleName: contact.middleName,
            lastName: contact.lastName,
            gender: contact.gender,
            birthDate: contact.dateOfBirth || null,
            homeBranchId: contact.homeBranchId,
            companyName: contact.company,
            designation: contact.designation,
            industry: contact.industry,
            department: contact.department,
            customerSince: contact.customerSince,
            city: contact.city,
            area: contact.area,
          };
          const importedContact = {
            ...mapLeadToContact(leadForContact, contacts),
            ...contact,
            id: String(leadId),
            phones: Array.isArray(savedRows) && savedRows.length
              ? mapGridRowsToMethods(savedRows).phones
              : contact.phones,
            emails: Array.isArray(savedRows) && savedRows.length
              ? mapGridRowsToMethods(savedRows).emails
              : contact.emails,
            emergencyContacts: savedEmergencyContacts?.length
              ? savedEmergencyContacts.map((row) => ({ ...row }))
              : Array.isArray(savedEmergencyContacts) || !contact.emergencyContacts.length
                ? [createBlankEmergencyContact()]
                : contact.emergencyContacts,
          };
          importedContacts.push({ contact: importedContact, wasCreated, sourceRow, sourceSheet });
          if (wasCreated) createdCount += 1;
        } catch (error) {
          if (savedLead && leadId != null) {
            importedContacts.push({
              contact: {
                ...mapLeadToContact(
                  { ...savedLead, leadId },
                  contacts,
                ),
                ...(contact || {}),
                id: String(leadId),
                emergencyContacts: wasCreated
                  ? [createBlankEmergencyContact()]
                  : emergencyContactsBeforeImport,
              },
              wasCreated,
              sourceRow,
              sourceSheet,
              partial: true,
            });
            if (wasCreated) createdCount += 1;
          }
          failures.push({
            type: "error",
            sourceRow,
            sourceSheet,
            values,
            name: contact ? `${contact.firstName} ${contact.lastName}` : "",
            phone: contact?.phones?.find((phone) => phone.type === "Primary")
              ? `${contact.phones.find((phone) => phone.type === "Primary").countryCode} ${contact.phones.find((phone) => phone.type === "Primary").number}`
              : "",
            result: savedLead ? "Partial" : "Failed",
            message: savedLead
              ? `Lead ${wasCreated ? "was created" : "was updated"}, but the import could not fully complete: ${error.message}`
              : error.message || "Unable to import this row.",
          });
        }
      }

      if (importedContacts.length) {
        setContacts((current) => {
          const byId = new Map(current.map((contact) => [String(contact.id), contact]));
          importedContacts.forEach(({ contact }) => byId.set(String(contact.id), contact));
          return Array.from(byId.values());
        });
        if (createdCount) setTotalContacts((count) => count + createdCount);
      }
      // Report is offered after every import: imported rows (to cross-check)
      // plus re-importable error / duplicate sheets when some rows failed.
      if (failures.length || importedContacts.length) {
        const updatedCount = importedContacts.length - createdCount;
        const branchNameById = new Map(
          (freshLookups.branches || []).map((branch) => [
            String(branch.id ?? branch.Id),
            branch.branch ?? branch.branchName ?? branch.BranchName ?? "",
          ]),
        );
        const filledCount = (list, key) =>
          (Array.isArray(list) ? list : []).filter((item) => String(item?.[key] ?? "").trim()).length;
        const importedRows = importedContacts.map(
          ({ contact, wasCreated, sourceRow, sourceSheet, partial }) => {
            const phone = firstPhoneDetails(contact);
            return {
              result: wasCreated ? "Created" : "Updated",
              leadId: contact.id,
              name: getListName(contact),
              phone: phone ? [phone.countryCode, phone.number].filter(Boolean).join(" ") : "",
              email: primaryEmail(contact) === "—" ? "" : primaryEmail(contact),
              city: contact.city || "",
              address: [contact.area, contact.city]
                .map((part) => String(part ?? "").trim())
                .filter(Boolean)
                .join(", "),
              homeBranch: branchNameById.get(String(contact.homeBranchId)) || "",
              // Sections imported for this lead (what was actually saved)
              partial: Boolean(partial),
              phones: filledCount(contact.phones, "number"),
              emails: filledCount(contact.emails, "email"),
              companies: String(contact.companyDetails?.companyName ?? "").trim() ? 1 : 0,
              emergencyContacts: (contact.emergencyContacts || []).filter(
                (row) => String(row?.phone ?? "").trim() || String(row?.relativeName ?? "").trim(),
              ).length,
              sourceSheet,
              sourceRow,
              note: partial ? "Lead saved, but some details did not import. See Input errors." : "",
            };
          },
        );
        const report = await buildPhoneBookFailureWorkbook(failures, {
          createdCount,
          updatedCount,
          imported: importedRows,
          sourceFileName: file.name,
          lookupData: createPhoneBookLookups({
            countries: freshLookups.countries,
            branches: freshLookups.branches,
            customerTypes: freshLookups.customerTypes,
            companyTypes: freshLookups.companyType,
            maritalStatuses: freshLookups.maritalStatuses,
            relationships: freshLookups.relationships,
            cityAreas: phoneBookCityAreas,
          }),
        });
        const duplicateCount = failures.filter(
          (failure) => failure.type === "duplicate",
        ).length;
        const inputErrorCount = failures.length - duplicateCount;
        setPendingImportReport({
          buffer: report,
          filename: "girikand-phonebook-import-results.xlsx",
          message: failures.length
            ? `${createdCount} new leads created; ${updatedCount} existing leads updated; ${inputErrorCount} input errors and ${duplicateCount} duplicate rows need review. The report contains a summary, the imported rows, and separate, re-importable detail sheets.`
            : `${createdCount} new leads created; ${updatedCount} existing leads updated. All workbook rows were imported. Save the report to cross-check the imported rows against your file.`,
        });
      } else {
        showMessage("No rows were imported from the workbook.", MESSAGE_TYPES.WARNING);
      }
    } catch (error) {
      showMessage(
        error.message || "Unable to import the workbook.",
        MESSAGE_TYPES.ERROR,
      );
    } finally {
      endWait();
      fileInput.value = "";
    }
  };
  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100";
  const originalPhonebookContact = editingId
    ? contacts.find((contact) => contact.id === editingId)
    : null;
  const originalPrimaryPhone = originalPhonebookContact?.phones?.find(
    (phone) => phone.type === "Primary",
  );
  const currentPrimaryPhone = form.phones?.find(
    (phone) => phone.type === "Primary",
  );
  const allowUnchangedLegacyPrimaryPhone =
    Boolean(currentPrimaryPhone?.number) &&
    !originalPrimaryPhone?.countryCode &&
    normalizePhoneDigits(currentPrimaryPhone?.number) ===
    normalizePhoneDigits(originalPrimaryPhone?.number);
  const tabProps = {
    form, setValue, setCompanyDetail, setEmergencyDetail, setPassportDetail,
    branches, branchLoadError, cityAreas: phoneBookCityAreas,
    countries, countryLoadError, phoneMatches,
    customerTypes, customerTypeLoadError,
    maritalStatus, maritalStatusLoadError,
    addressTypes, addressTypesError,
    companyType,companyTypeLoadError,
    hasFieldError, getFieldError,
    updatePhoneValue, checkPhoneMatches,
    emergencyRelations,
    emergencyRelationsError: emergencyRelationsError || emergencyContactsLoadError,
    updateEmergencyContactValue,
    addEmergencyContact,
    removeEmergencyContact,
    allowUnchangedLegacyPrimaryPhone,
    lockPrimaryNumber: !isAdding && !canEditPrimaryNumber, // Release V8 · Phone Book access
    isAdding, // Release V8: Customer since shows today for a new contact
    setFamilyMemberEmergency,
    setArrayItem, addArrayItem, removeArrayItem, setAddressItem, addAddress, setAddresses: saveAddresses, setAddressesOnForm: setAddresses,
    onAddressPopupTouched: setIsAddressPopupTouched,
    removeAddress, addTagValue, familyTagInput, setFamilyTagInput,
    interestInput, setInterestInput, handlePhotoUpload, inputClass,
  };

  if (!resolvedPermissions.canViewPhonebook) {
    return (
      <div className="phonebook-revamp phonebook-access-denied">
        <p>You do not have permission to view the phonebook.</p>
      </div>
    );
  }

  return (
    <div className="phonebook-revamp">
      <LoadingOverlay visible={waitCount > 0} label={waitLabel} />
      <div className="phonebook-shell">
        <header className="phonebook-header">
          <div className="phonebook-heading">
            <span className="phonebook-brand-icon" aria-hidden="true">P</span>
            <div>
              <h1>Phonebook</h1>
              <p>{totalContacts.toLocaleString()} contacts</p>
            </div>
          </div>
          <div className="phonebook-header-actions">
            {resolvedPermissions.canImportContacts && (
              <button
                type="button"
                onClick={downloadImportTemplate}
                className="phonebook-button phonebook-button-secondary"
              >
                Excel template
              </button>
            )}
            {resolvedPermissions.canImportContacts && (
              <label className="phonebook-button phonebook-button-secondary">
                <span aria-hidden="true">↑</span> Import
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={importContacts}
                  aria-label="Import contacts from Excel workbook"
                  className="phonebook-file-input"
                />
              </label>
            )}
            {/* {resolvedPermissions.canExportContacts && (
              <button
                type="button"
                onClick={exportContacts}
                className="phonebook-button phonebook-button-secondary"
              >
                <span aria-hidden="true">↓</span> Export
              </button>
            )} */}
            {canCreateContact && (
              <button
                type="button"
                onClick={() => unsavedGuard.askBefore(openAdd)}
                className="phonebook-button phonebook-button-primary"
              >
                <span aria-hidden="true">＋</span> Add contact
              </button>
            )}
          </div>
        </header>

        <main className="phonebook-workspace">
          <aside className="phonebook-sidebar" aria-label="Contact list">
            <div className="phonebook-sidebar-tools">
              {/* Release V8: search and "Show customers of" share one row */}
              <div className="phonebook-search-row">
                <label className={`phonebook-search ${search ? "is-active" : ""}`}>
                  <span aria-hidden="true">⌕</span>
                  <input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                    }}
                    placeholder="Search name, phone, email"
                    aria-label="Search contacts"
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && search) setSearch("");
                    }}
                  />
                  {search && (
                    <button
                      type="button"
                      className="phonebook-search-clear"
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                      title="Clear search"
                    >
                      ×
                    </button>
                  )}
                </label>
                {/* Release V8 · Phone Book access: whose customers to list (ViewTeam / ViewAll) */}
                {showOwnerFilter && (
                  <label className="phonebook-owner-filter">
                    <span className="phonebook-owner-filter-label">Show customers of</span>
                    <select
                      value={ownerFilter}
                      onChange={(event) => setOwnerFilter(event.target.value)}
                      aria-label="Show customers of"
                      title="Show customers of"
                    >
                      {phoneBookAccess?.canViewAll && <option value="">Everyone</option>}
                      <option value={phoneBookAccess?.canViewAll ? "me" : ""}>Me</option>
                      {phoneBookAccess?.canViewTeam && teamMembers.length > 0 && (
                        <option value="team">All (me + team of {teamMembers.length})</option>
                      )}
                      {phoneBookAccess?.canViewTeam && teamMembers.length > 0 && (
                        <optgroup label="Team member">
                          {teamMembers.map((member) => (
                            <option key={member.userId} value={member.userId}>
                              {"\u00A0\u00A0".repeat(Math.max(0, member.level - 1))}{member.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </label>
                )}
              </div>
              <div className="phonebook-quick-filters">
                <button
                  type="button"
                  className="phonebook-filter-chip is-active"
                  onClick={() => {
                    setCityFilter("All");
                    setCreatedByFilter("All");
                    setBranchFilter("All");
                    setCountryCodeFilter("All");
                    setCategoryFilter("All");
                    setSourceFilter("All");
                  }}
                >
                  My contacts
                </button>
                {/* Source is no longer captured: only show this filter if old data has sources */}
                {sources.length > 0 && (
                  <label className="phonebook-filter-select">
                    <span className="sr-only">Filter by source</span>
                    <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
                      <option value="All">Source</option>
                      {sources.map((source) => <option key={source} value={source}>{source}</option>)}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  className={`phonebook-filter-chip ${sortOrder === "recent" ? "is-active" : ""}`}
                  onClick={() => setSortOrder((current) => current === "recent" ? "A-Z" : "recent")}
                >
                  Last contacted
                </button>
              </div>
              <div className="phonebook-list-filters">
                <label className={cityFilter !== "All" ? "is-filtered" : ""}>
                  <span className="sr-only">City</span>
                  <select value={cityFilter} onChange={(event) => setCityFilter(event.target.value)}>
                    {cities.map((city) => <option key={city} value={city}>{city === "All" ? "All cities" : city}</option>)}
                  </select>
                </label>
                {/* Home branch filter: options come from the branch API (GetBranchList) */}
                <label className={branchFilter !== "All" ? "is-filtered" : ""}>
                  <span className="sr-only">Home branch</span>
                  <select
                    value={branchFilter}
                    onChange={(event) => setBranchFilter(event.target.value)}
                    aria-label="Filter by home branch"
                  >
                    <option value="All">All branches</option>
                    {branches.map((branch) => {
                      const id = String(branch.id ?? branch.Id);
                      return (
                        <option key={id} value={id}>
                          {branch.branch ?? branch.branchName ?? branch.BranchName}
                        </option>
                      );
                    })}
                  </select>
                </label>
                {/* Release V8 · Created by: who created the customer (Lead.CreatedBy_UserID) */}
                {filterOptions.creators.length > 0 && (
                  <label className={createdByFilter !== "All" ? "is-filtered" : ""}>
                    <span className="sr-only">Created by</span>
                    <select
                      value={createdByFilter}
                      onChange={(event) => setCreatedByFilter(event.target.value)}
                      aria-label="Filter by who created the customer"
                    >
                      <option value="All">Created by: anyone</option>
                      {filterOptions.creators.map((creator) => (
                        <option key={creator.userId} value={creator.userId}>{creator.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                {/* Country code: only codes used on the listed contacts' primary phones */}
                <label className={countryCodeFilter !== "All" ? "is-filtered" : ""}>
                  <span className="sr-only">Country code</span>
                  <select
                    value={countryCodeFilter}
                    onChange={(event) => setCountryCodeFilter(event.target.value)}
                    aria-label="Filter by country code"
                  >
                    <option value="All">All codes</option>
                    {countryCodeOptions.map(({ code, label }) => (
                      <option key={code} value={code}>{label}</option>
                    ))}
                  </select>
                </label>
                {/* // V8 2026-12-17: VIP / VVIP contacts (from Customer category) */}
                <label className={categoryFilter !== "All" ? "is-filtered" : ""}>
                  <span className="sr-only">Customer category</span>
                  <select
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value)}
                    aria-label="Filter by VIP or VVIP"
                  >
                    <option value="All">All customers</option>
                    <option value="VIP_VVIP">VIP and VVIP</option>
                    <option value="VIP">VIP only</option>
                    <option value="VVIP">VVIP only</option>
                  </select>
                </label>
                {/* One button to clear every filter; shows how many are on */}
                <button
                  type="button"
                  className={`phonebook-clear-filters ${activeFilterCount ? "is-active" : ""}`}
                  onClick={clearAllFilters}
                  disabled={!activeFilterCount}
                  title={activeFilterCount ? "Clear all filters" : "No filters applied"}
                >
                  {activeFilterCount ? `Clear (${activeFilterCount})` : "Clear"}
                </button>
              </div>
            </div>

            {contactsError && (
              <div role="alert" className="phonebook-list-error">
                {contactsError}
              </div>
            )}

            {isLoadingContacts && contacts.length === 0 && (
              <div className="phonebook-list-status">Loading CRM contacts…</div>
            )}

            <div className="phonebook-list-body">
              <div className="phonebook-contact-list">
                {filteredContacts.map((contact) => {
                  const isSelected = selectedContact?.id === contact.id;
                  const primaryPhone = firstPhone(contact);
                  const homeBranch = branches.find(
                    (item) => String(item.id ?? item.Id) === String(contact.homeBranchId),
                  );
                  const homeBranchName =
                    homeBranch?.branch ?? homeBranch?.branchName ?? homeBranch?.BranchName ?? "";
                  const categoryName = getCustomerTypeName(customerTypes, contact.customerType);
                  const isPremium = isPremiumCustomerType(categoryName);
                  return (
                    <div
                      className={`phonebook-contact-row ${isSelected ? "is-selected" : ""}`}
                      key={contact.id}
                    >
                      <button
                        type="button"
                        className="phonebook-contact-select"
                        onClick={() => {
                          if (isSelected && hasUnsavedChanges) return; // already open
                          unsavedGuard.askBefore(() => openEdit(contact));
                        }}
                        aria-current={isSelected ? "true" : undefined}
                      >
                        {contact.photo ? (
                          <img src={contact.photo} alt="" className="phonebook-avatar" />
                        ) : (
                          <span className={`phonebook-avatar phonebook-avatar-initials ${isSelected ? "is-selected" : ""}`}>
                            {getInitials(contact)}
                          </span>
                        )}
                        <span className="phonebook-contact-copy">
                          <strong>{getListName(contact)}</strong>
                          <span>{resolvedPermissions.canViewContact ? primaryPhone : "Contact"}</span>
                          {/* Release V8: who created the customer first, and enquiries by status */}
                          {contact.createdByName && (
                            <span className="phonebook-contact-createdby" title={`Created by ${contact.createdByName}`}>
                              Created by {contact.createdByName}
                            </span>
                          )}
                          <EnquiryChips counts={contact.enquiryCounts} />
                        </span>
                        <span className="phonebook-contact-meta">
                          {/* Home branch sits on the name line, far right */}
                          {homeBranchName && (
                            <span
                              className="phonebook-contact-branch"
                              title={`Home branch: ${homeBranchName}`}
                            >
                              <span className="phonebook-contact-branch-name">{homeBranchName}</span>
                              <span className="phonebook-contact-branch-caption">Home branch</span>
                            </span>
                          )}
                          {categoryName && (
                            <span
                              className={`phonebook-contact-category ${isPremium ? "is-premium" : ""}`}
                              title={`Customer category: ${categoryName}`}
                            >
                              {isPremium && <CrownIcon />}
                              {categoryName}
                            </span>
                          )}
                          {contact.lastContactedAt && (
                            <span>{formatLastContacted(contact.lastContactedAt)}</span>
                          )}
                        </span>
                      </button>
                    </div>
                  );
                })}
                {/* Release V8: reaching this marker loads the next page */}
                {hasMoreContacts && (
                  <div ref={loadMoreRef} className="phonebook-load-more" aria-live="polite">
                    {isLoadingMoreContacts ? "Loading more contacts..." : "Scroll for more contacts"}
                  </div>
                )}
                {!isLoadingContacts && filteredContacts.length === 0 && (
                  <div className="phonebook-empty-state">
                    <strong>No contacts found</strong>
                    <span>Try a different search or filter.</span>
                    {canCreateContact && (
                      <button type="button" onClick={() => unsavedGuard.askBefore(openAdd)} className="phonebook-button phonebook-button-primary">
                        Add contact
                      </button>
                    )}
                  </div>
                )}
              </div>

              <nav className="phonebook-alphabet" aria-label="Jump to contact by last name">
                <button
                  type="button"
                  aria-pressed={!selectedLetter}
                  className={!selectedLetter ? "is-active" : ""}
                  onClick={() => {
                    setSelectedLetter("");
                  }}
                  title="Show all contacts"
                >
                  All
                </button>
                {Array.from({ length: 26 }, (_, index) =>
                  String.fromCharCode(65 + index),
                ).map((letter) => (
                  <button
                    type="button"
                    key={letter}
                    aria-label={`Show contacts beginning with ${letter}`}
                    aria-pressed={selectedLetter === letter}
                    className={selectedLetter === letter ? "is-active" : ""}
                    onClick={() => {
                      setSelectedLetter(letter);
                    }}
                  >
                    {letter}
                  </button>
                ))}
              </nav>
            </div>
            <footer className="phonebook-sidebar-footer">
              <span>
                Showing {filteredContacts.length} of {totalContacts} contacts
                {activeFilterCount > 0 && (
                  <strong className="phonebook-filtered-note"> (filtered)</strong>
                )}
              </span>
            </footer>
          </aside>

          <section className="phonebook-profile" aria-label="Contact details">
            {!resolvedPermissions.canViewContact && !isAdding ? (
              <div className="phonebook-profile-empty">You do not have permission to view contact details.</div>
            ) : selectedContact || isAdding ? (
              <form
                onSubmit={saveContact}
                className="phonebook-editor-form"
              >
                <header className="phonebook-profile-header">
                  {(form.photo || selectedContact?.photo) ? (
                    <img src={form.photo || selectedContact.photo} alt="" className="phonebook-profile-avatar" />
                  ) : (
                    <span className="phonebook-profile-avatar phonebook-avatar-initials">
                      {getInitials(form)}
                    </span>
                  )}
                  <div className="phonebook-profile-identity">
                    <h2>{isAdding ? "Add contact" : getFullName(form)}</h2>
                    <p>
                      {firstPhone(form)}
                      {primaryEmail(form) !== "—" ? ` · ${primaryEmail(form)}` : ""}
                    </p>
                  </div>
                  {/* Release V8: who created the customer and their enquiry dates, one per row, on the
                      right of the header (above Customer category) */}
                  {!isAdding && enquirySummary && (
                    <dl className="phonebook-profile-history" aria-label="Customer history">
                      <div>
                        <dt>Created by</dt>
                        <dd>
                          {enquirySummary.createdByName || "Not recorded"}
                          {enquirySummary.createdAt ? ` on ${formatShortDate(enquirySummary.createdAt)}` : ""}
                        </dd>
                      </div>
                      <div>
                        <dt>In touch since</dt>
                        <dd>{enquirySummary.firstEnquiryAt ? formatShortDate(enquirySummary.firstEnquiryAt) : "—"}</dd>
                      </div>
                      <div>
                        <dt>Last enquiry</dt>
                        <dd>{enquirySummary.lastEnquiryAt ? formatShortDate(enquirySummary.lastEnquiryAt) : "—"}</dd>
                      </div>
                    </dl>
                  )}
                </header>


                {/* <div className="phonebook-communication-actions" aria-label="Contact actions">
                  {selectedPhone ? (
                    <a className="phonebook-button phonebook-button-secondary" href={`tel:${dialableNumber(selectedPhone)}`}>Call</a>
                  ) : (
                    <button type="button" className="phonebook-button phonebook-button-secondary is-disabled" disabled>Call</button>
                  )}
                  {selectedPhone?.whatsapp ? (
                    <a className="phonebook-button phonebook-button-secondary" href={`https://wa.me/${dialableNumber(selectedPhone).replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>
                  ) : (
                    <button type="button" className="phonebook-button phonebook-button-secondary is-disabled" disabled>WhatsApp</button>
                  )}
                  {selectedPhone ? (
                    <a className="phonebook-button phonebook-button-secondary" href={`sms:${dialableNumber(selectedPhone)}`}>SMS</a>
                  ) : (
                    <button type="button" className="phonebook-button phonebook-button-secondary is-disabled" disabled>SMS</button>
                  )}
                  {selectedEmail ? (
                    <a className="phonebook-button phonebook-button-secondary" href={`mailto:${selectedEmail.email}`}>Email</a>
                  ) : (
                    <button type="button" className="phonebook-button phonebook-button-secondary is-disabled" disabled>Email</button>
                  )}
                </div> */}

                {visibleTabs.length > 0 ? (
                  <>
                    {hasUnsavedChanges && (
                      <div role="status" className="phonebook-unsaved-bar">
                        <strong>Unsaved changes</strong>
                        <span>Click {isAdding ? "Save Contact" : "Update Contact"} to save them.</span>
                      </div>
                    )}
                    <div className="phonebook-profile-tabbar">
                    <div role="tablist" aria-label="Contact sections" className="phonebook-profile-tabs">
                      {visibleTabs.map(({ key, label }) => (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeTab === key}
                          className={`phonebook-profile-tab ${activeTab === key ? "is-active" : ""}`}
                          key={key}
                          onClick={() => setActiveTab(key)}
                        >
                          {label}
                          {key === "enquiries" && (enquiryCount ?? listEnquiryCount) ? ` (${enquiryCount ?? listEnquiryCount})` : ""}
                        </button>
                      ))}
                    </div>
                    {/* LAYOUT 2026-12-16: Customer since moved back to the Personal details tab (third row, next to home branch)
                     Customer since (moved here from Personal details), next to Customer category 
                    <label className="phonebook-profile-since">
                      <span className="phonebook-profile-category-label">Customer since</span>
                      <input
                        type="date"
                        value={form.customerSince || ""}
                        onChange={(e) => setValue("customerSince", e.target.value)}
                        title={form.customerSince ? undefined : "Date they became a customer"}
                        disabled={
                          !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                          !resolvedPermissions.tabs.details?.canEdit
                        }
                      />
                    </label>
                    */}
                    {/* Customer category (moved here from Personal details): marks the whole profile */}
                    <label
                      className={`phonebook-profile-category ${isPremiumCustomerType(getCustomerTypeName(customerTypes, form.customerType)) ? "is-premium" : ""}`}
                    >
                      {isPremiumCustomerType(getCustomerTypeName(customerTypes, form.customerType)) && <CrownIcon />}
                      <span className="phonebook-profile-category-label">Customer category</span>
                      <select
                        value={form.customerType ?? ""}
                        onChange={(e) => setValue("customerType", e.target.value)}
                        disabled={
                          !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                          !resolvedPermissions.tabs.details?.canEdit
                        }
                      >
                        <option value="">Select Customer Type</option>
                        {customerTypes.map((custType) => (
                          <option key={custType.id} value={custType.id}>
                            {custType.customerType}
                          </option>
                        ))}
                      </select>
                    </label>
                    </div>
                    {/* Personal details tab: left details and right addresses scroll separately (wide screens) */}
                    <div className={`phonebook-profile-content ${activeTab === "details" ? "is-split-scroll" : ""}`}>
                      {formErrors.length > 0 && (
                        <div role="alert" className="phonebook-validation-summary">
                          <strong>Please correct these fields before saving:</strong>
                          <ul>
                            {formErrors.map((error, index) => (
                              <li key={`${error.tab}-${index}`}>{error.message}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div hidden={activeTab !== "details"} className="phonebook-details-pane">
                        <fieldset
                          disabled={
                            !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                            !resolvedPermissions.tabs.details?.canEdit
                          }
                          className="phonebook-tab-fieldset"
                        >
                          <PersonalDetailsTab {...tabProps} />
                        </fieldset>
                      </div>
                      {canViewContactSection && (
                        <div hidden={activeTab !== "contact"}>
                          <fieldset
                            disabled={
                              !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                              !resolvedPermissions.tabs.contact?.canEdit
                            }
                            className="phonebook-tab-fieldset"
                          >
                            <ContactMethodsTab {...tabProps} />
                          </fieldset>
                        </div>
                      )}
                      <div hidden={activeTab !== "family"}>
                        <fieldset
                          disabled={
                            !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                            !resolvedPermissions.tabs.family?.canEdit
                          }
                          className="phonebook-tab-fieldset"
                        >
                          <FamilyDetailsTab {...tabProps} />
                        </fieldset>
                      </div>
                      <div hidden={activeTab !== "travel"}>
                        <fieldset
                          disabled={
                            !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                            !resolvedPermissions.tabs.travel?.canEdit
                          }
                          className="phonebook-tab-fieldset"
                        >
                          <TravelDetailsTab {...tabProps} />
                        </fieldset>
                      </div>
                      <div hidden={activeTab !== "address"}>
                        <fieldset
                          disabled={
                            !(isAdding ? canCreateContact : resolvedPermissions.canEditContact) ||
                            !resolvedPermissions.tabs.address?.canEdit
                          }
                          className="phonebook-tab-fieldset"
                        >
                          <AddressDetailsTab {...tabProps} />
                        </fieldset>
                      </div>
                      {/* Release V8 · Enquiries tab (read-only; Open opens the lead to update) */}
                      {!isAdding && (
                        <div hidden={activeTab !== "enquiries"}>
                          <EnquiriesTab
                            leadId={selectedContactIdForGrid}
                            isActive={activeTab === "enquiries"}
                            onCountChange={setEnquiryCount}
                          />
                        </div>
                      )}
                      {/* <PhoneBookExtraTabs activeTab={activeTab} contact={form} contacts={contacts} branches={branches} countries={countries} printedBy={[sessionUser?.user?.firstName, sessionUser?.user?.lastName].filter(Boolean).join(" ") || "You"} /> PROTOTYPE (remove with src/PhoneBookPrototype) */}
                    </div>
                    <footer className="phonebook-editor-footer">
                      <span>
                        {isAdding || canEditContactRecord
                          ? "Lead details and phone/email are saved to the CRM. Extended profile sections remain in this browser."
                          : "View-only access"}
                      </span>
                      {(isAdding ? canCreateContact : canEditContactRecord) && (
                        <div>
                          <button type="button" className="phonebook-button phonebook-button-secondary" onClick={cancelEditing}>
                            Cancel
                          </button>
                          <button type="submit" className="phonebook-button phonebook-button-primary">
                            {isAdding ? "Save Contact" : "Update Contact"}
                          </button>
                        </div>
                      )}
                    </footer>
                  </>
                ) : (
                  <div className="phonebook-profile-empty">No contact sections are currently available.</div>
                )}
              </form>
            ) : (
              <div className="phonebook-profile-empty">Select a contact to view their details.</div>
            )}
          </section>
        </main>
      </div>
      {/* Release V8: on the body and above the address popup, which may be open */}
      {unsavedGuard.isAsking && createPortal(
        <div style={{ position: "relative", zIndex: 100000 }}>
          <MessageBox
            show
            type={MESSAGE_TYPES.QUESTION}
            message={isAdding
              ? "You have unsaved changes.\nThis new contact and its addresses are not saved yet. If you leave now, they will be lost."
              : `You have unsaved changes.\nThe changes to ${getFullName(form)} are not saved yet. If you leave now, they will be lost.`}
            yesLabel="Leave without saving"
            noLabel="Stay"
            onClose={unsavedGuard.stay}
            onConfirm={unsavedGuard.leave}
            confirmMode={true}
          />
        </div>,
        document.body,
      )}
      {duplicateConfirmation && (
        <MessageBox
          show={Boolean(duplicateConfirmation)}
          type={MESSAGE_TYPES.QUESTION}
          message={duplicateConfirmation}
          onClose={() => resolveDuplicateConfirmation(false)}
          onConfirm={() => resolveDuplicateConfirmation(true)}
          confirmMode={true}
        />
      )}
      {pendingImportReport && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black bg-opacity-50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="phonebook-import-report-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <h2
              id="phonebook-import-report-title"
              className="mb-3 text-lg font-semibold text-slate-900"
            >
              Import report is ready
            </h2>
            <p className="mb-4 whitespace-pre-line text-sm text-slate-700">
              {pendingImportReport.message}
            </p>
            <p className="mb-6 text-sm text-slate-600">
              {typeof window !== "undefined" &&
              typeof window.showSaveFilePicker === "function"
                ? "Choose Save report to select the file name and location."
                : "This browser does not support a location picker. Save report will download the file using your browser's download settings."}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="rounded px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                onClick={() => setPendingImportReport(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="phonebook-button phonebook-button-primary"
                onClick={savePendingImportReport}
              >
                Save report
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-xl"
        >
          {toast}
        </div>
      )}

    </div>
  );
}
