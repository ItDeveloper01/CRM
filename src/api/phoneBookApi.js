import { MessageType } from "@microsoft/signalr";
import config from "../config";


const PHONEBOOK_URL = `${config.apiUrl}/PhoneBook`;

// Release V8 · Phone Book access (2026-12-22): Phone Book needs the login token (it shows each
// user only their customers), so every call sends it unless the caller already set one.
function loginTokenHeader() {
  try {
    const token = JSON.parse(sessionStorage.getItem("loggedInUser") || "null")?.token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function request(path, options = {}, baseUrl = PHONEBOOK_URL) {
  debugger;
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...loginTokenHeader(),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const responseText = await response.text();
    let responseBody;
    try {
      responseBody = responseText ? JSON.parse(responseText) : null;
      console.log("Response Body :", responseBody);
    } catch {
      responseBody = null;
    }
    const errors = responseBody?.errors;
    const fieldMessages = errors
      ? Object.values(errors).flat().filter(Boolean)
      : [];
    const message =
      fieldMessages.join("\n") ||
      responseBody?.detail ||
      responseBody?.message ||
      responseText ||
      `Phonebook request failed (${response.status}).`;
    const error = new Error(message);
    error.errors = errors || null;
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) return null;
  return response.json();
}

const authenticatedHeaders = (token) => {
  if (!token) throw new Error("User authentication is required.");
  return { Authorization: `Bearer ${token}` };
};

export function getPhoneBookContacts(
  { search, letter, owner, filters = {}, page = 1, pageSize = 100 },
  signal,
) {
  debugger;
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  console.log("Phone book contacts : ", query);
  if (search?.trim()) query.set("search", search.trim());
  if (letter) query.set("letter", letter);
  if (owner) query.set("owner", owner); // Release V8 · "Show customers of": me | team | all | user id
  // Release V8 · list filters run on the server, so the list can load page by page
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "" && value !== "All") query.set(key, String(value));
  });
  // console.log("Request details:", request);
  return request(`?${query}`, { signal });
}

// Release V8 · creator, first/last enquiry and Open / Confirmed / Postponed / Lost per vertical
export function getCustomerEnquirySummary(leadId, signal) {
  return request(`/${leadId}/GetCustomerEnquirySummary`, { signal });
}

// Release V8 · Enquiries tab: same data as Call Outreach "View travels", with the Phone Book access rule
export function getCustomerTravelHistory(leadId, signal) {
  return request(`/${leadId}/GetCustomerTravelHistory`, { signal });
}

// Release V8 · Enquiries tab "Open": one enquiry of this customer, ready for the lead form
// categoryId: CRMMaster.LeadCategoryMaster Id (from the enquiry row)
export function getEnquiryForUpdate(leadId, categoryId, enquiryId, signal) {
  const query = new URLSearchParams({ categoryId: String(categoryId), enquiryId: String(enquiryId) });
  return request(`/${leadId}/GetEnquiryForUpdate?${query}`, { signal });
}

// Release V8 · { cities, countryCodes } for the filter drop-downs, within the customers the user may see
export function getPhoneBookFilterOptions(owner, signal) {
  const query = new URLSearchParams();
  if (owner) query.set("owner", owner);
  return request(`/GetPhoneBookFilterOptions?${query}`, { signal });
}

// Release V8 · address types from CRMMaster.AddressTypeMaster: [{ addressTypeId, code, name, displayOrder }]
export function getPhoneBookAddressTypes(signal) {
  return request("/GetAddressTypeList", { signal });
}

// Release V8 · Phone Book access: { canViewAll, canViewTeam, canEditPrimaryNumber, teamMembers } for the logged-in user
export function getMyPhoneBookAccess(signal) {
  return request("/GetMyPhoneBookAccess", { signal });
}

export function getPhoneBookContactGrid(leadId, signal) {
  // debugger;
  console.log("Phone book contacts : ");
  return request(`/${encodeURIComponent(leadId)}/contacts`, { signal });
}

export function createPhoneBookContact(contact) {
  return request("", {
    method: "POST",
    body: JSON.stringify(contact),
  });
}

// Release V8: returns { rows: [phone / email rows], addresses: [saved addresses with their ids] }
export function savePhoneBookContactGrid(leadId, contact) {
  debugger;
  return request(`/${encodeURIComponent(leadId)}/contacts`, {
    method: "PUT",
    body: JSON.stringify(contact),
  });
}

// Release V8: saves only the addresses (the full array) and returns them as stored, with their ids
export function saveCustomerAddresses(leadId, addresses) {
  return request(`/${encodeURIComponent(leadId)}/SaveCustomerAddresses`, {
    method: "PUT",
    body: JSON.stringify(addresses),
  });
}

export function getPhoneBookEmergencyContacts(leadId, token, signal) {
  return request(
    `/${encodeURIComponent(leadId)}/emergency-contacts`,
    { signal, headers: authenticatedHeaders(token) },
    `${config.apiUrl}/leads`,
  );
}

export function savePhoneBookEmergencyContacts(leadId, contacts, token) {
  return request(
    `/${encodeURIComponent(leadId)}/emergency-contacts`,
    {
      method: "PUT",
      body: JSON.stringify(contacts),
      headers: authenticatedHeaders(token),
    },
    `${config.apiUrl}/leads`,
  );
}

export function getPhoneBookEmergencyContactRelations(token, signal) {
  return request(
    "/emergency-contact-relationships",
    { signal, headers: authenticatedHeaders(token) },
    `${config.apiUrl}/leads`,
  );
}

export async function getPhoneBookBranches(token, signal) {
  if (!token)
    throw new Error("User authentication is required to load branches.");

  const response = await fetch(`${config.apiUrl}/Users/GetBranchList`, {
    signal,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Unable to load branches (${response.status}).`);
  }

  return response.json();
}

export async function getPhoneBookCountries(signal) {
  const query = new URLSearchParams({
    fields: "id,countryName,countryCode,mobileCode",
  });
  const response = await fetch(
    `${config.apiUrl}/MasterData/GetCountryList?${query}`,
    { signal },
  );
  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Unable to load countries (${response.status}).`,
    );
  }

  return response.json();
}

export async function getPhoneBookCustomerTypes(token, signal) {
  if (!token)
    throw new Error("User authentication is required to load customer types.");

  const response = await fetch(
    `${config.apiUrl}/MasterData/GetCustomerTypeList`,
    {
      signal,
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Unable to load customer types (${response.status}).`,
    );
  }

  return response.json();
}

export async function getPhoneBookMaritalStatus(token, signal) {
  if (!token)
    throw new Error("User authentication is required to load Marital status.");
  
  try {
    debugger;
    const response = await fetch(
      `${config.apiUrl}/MasterData/GetMaritalStatusList`,
      {
        signal,
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!response.ok) {
      const message = await response.text();
      throw new Error(
        message || `Unable to load marital status (${response.status}).`,
      );
    }

    return response.json();
  } catch (error) {
    console.error("Error while Fetching Marital Status", error);
  }
}

//fetch company details 
export async function getPhoneBookCompanyType(token, signal) {
  if (!token)
    throw new Error("User authentication is required to load Company Type.");
  
  try {
    debugger;
    const response = await fetch(
      `${config.apiUrl}/MasterData/GetCompanyTypeList`,
      {
        signal,
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!response.ok) {
      const message = await response.text();
      throw new Error(
        message || `Unable to load company type  (${response.status}).`,
      );
    }

    return response.json();
  } catch (error) {
    console.error("Error while Fetching Company Type", error);
  }
}




export function findPhoneBookMatches(phone, countryCode, excludeLeadId) {
  const query = new URLSearchParams({ phone, countryCode });
  if (excludeLeadId) query.set("excludeLeadId", String(excludeLeadId));
  return request(`/phone-matches?${query}`);
}
