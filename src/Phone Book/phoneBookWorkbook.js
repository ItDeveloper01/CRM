import ExcelJS from "exceljs";
import { validatePhonePair } from "./phoneValidation";

export const PHONEBOOK_TYPES = [
  "Primary",
  "Secondary",
  "Work",
  "Office",
  "Other",
];
export const EMERGENCY_CONTACT_SLOTS = [1, 2, 3];

export const PHONEBOOK_WORKBOOK_HEADERS = [
  "Prefix",
  "First name",
  "Middle name",
  "Last name",
  "Gender",
  "Date of birth",
  "Home branch",
  "Customer type",
  "Company",
  "Designation",
  "Industry",
  "Department",
  "Customer since",
  "City",
  "Area",
  "Marital status",
  "Source",
  "Customer ID",
  "Category",
  "Company name",
  "Legal / registered company name",
  "GST number",
  "PAN number",
  "Company type",
  "Company email",
  "Company phone",
  "Website",
  ...PHONEBOOK_TYPES.flatMap((type) => [
    `${type} country code`,
    `${type} phone`,
    `${type} WhatsApp`,
    `${type} email`,
  ]),
  ...EMERGENCY_CONTACT_SLOTS.flatMap((slot) => [
    `Emergency ${slot} country code`,
    `Emergency ${slot} phone`,
    `Emergency ${slot} relative name`,
    `Emergency ${slot} relationship`,
    `Emergency ${slot} profession`,
  ]),
];

const REQUIRED_HEADERS = [
  "Prefix",
  "First name",
  "Last name",
  "Gender",
  "Home branch",
  "Primary country code",
  "Primary phone",
];

const LOOKUP_COLUMNS = [
  { key: "prefixes", name: "PhonebookPrefixes", title: "Prefix", column: 1 },
  { key: "genders", name: "PhonebookGenders", title: "Gender", column: 2 },
  {
    key: "branches",
    name: "PhonebookBranches",
    title: "Home Branch",
    column: 3,
  },
  {
    key: "customerTypes",
    name: "PhonebookCustomerTypes",
    title: "Customer Type",
    column: 4,
  },
  { key: "countries", title: "Country", column: 5 },
  {
    key: "countryCodes",
    name: "PhonebookCountryCodes",
    title: "Country Code",
    column: 6,
  },
  {
    key: "relationships",
    name: "PhonebookRelationships",
    title: "Relationship",
    column: 7,
  },
  { key: "cities", name: "PhonebookCities", title: "City", column: 8 },
  { key: "areas", name: "PhonebookAreas", title: "Area", column: 9 },
  {
    key: "maritalStatuses",
    name: "PhonebookMaritalStatuses",
    title: "Marital Status",
    column: 10,
  },
  {
    key: "categories",
    name: "PhonebookCategories",
    title: "Category",
    column: 11,
  },
  { key: "yesNo", name: "PhonebookYesNo", title: "WhatsApp", column: 12 },
  {
    key: "companyTypes",
    name: "PhonebookCompanyTypes",
    title: "Company Type",
    column: 13,
  },
];

const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const digits = (value) => String(value ?? "").replace(/\D/g, "");
const branchName = (branch) =>
  branch.branch ?? branch.branchName ?? branch.BranchName;
const getCustomerTypeName = (type) =>
  type.customerType ?? type.CustomerType ?? type.name ?? type.Name;
const getMaritalStatusName = (item) =>
  item.maritalStatusName ??
  item.MaritalStatusName ??
  item.maritalStatus ??
  item.MaritalStatus;
const getCompanyTypeName = (item) =>
  item.companyTypeName ??
  item.CompanyTypeName ??
  item.companyType ??
  item.CompanyType ??
  item.name ??
  item.Name;
const countryName = (country) => country.countryName ?? country.CountryName;
const countryMobileCode = (country) => country.mobileCode ?? country.MobileCode;
const relationName = (relation) => relation.name ?? relation.Name;
const relationCode = (relation) => relation.code ?? relation.Code;
const cellText = (value, header = "") => {
  if (value == null) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const isDateHeader = /date|since/i.test(header);
  const textValue = String(value).trim();
  const dateSerial =
    typeof value === "number"
      ? value
      : isDateHeader && /^\d+(?:\.\d+)?$/.test(textValue)
        ? Number(textValue)
        : NaN;
  if (
    isDateHeader &&
    Number.isFinite(dateSerial) &&
    dateSerial > 0 &&
    dateSerial < 2958466
  ) {
    return new Date(Date.UTC(1899, 11, 30) + dateSerial * 86400000)
      .toISOString()
      .slice(0, 10);
  }
  if (typeof value === "object") {
    if ("formula" in value) {
      return value.result == null ? "" : cellText(value.result, header);
    }
    if ("text" in value) return String(value.text ?? "");
    if ("result" in value) return cellText(value.result);
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text || "").join("");
    }
  }
  return String(value).trim();
};

const listValues = (values) => {
  const seen = new Set();
  return (values || []).filter((value) => {
    const text = String(value ?? "").trim();
    if (!text || seen.has(text)) return false;
    seen.add(text);
    return true;
  });
};
const columnName = (index) => {
  let number = index;
  let name = "";
  while (number > 0) {
    const remainder = (number - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    number = Math.floor((number - 1) / 26);
  }
  return name;
};

// Subtle, muted palette for every generated workbook (template, export, error report).
// Soft tinted fills with dark text; only the title bar uses a deep slate.
const PALETTE = {
  titleFill: "FF34495E",
  titleFont: "FFFFFFFF",
  subtitleFont: "FF5B6B7B",
  headerFill: "FFEEF2F6",
  headerFont: "FF2E3F50",
  border: "FFC9D3DD",
  reviewFill: "FFE6E8EB",
  reviewFont: "FF404B57",
  errorFill: "FFF5E1E1",
  errorFont: "FF8A3434",
  duplicateFill: "FFF6EBD9",
  duplicateFont: "FF8A5A1C",
};
const solidFill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thinBorder = () => {
  const side = { style: "thin", color: { argb: PALETTE.border } };
  return { top: side, left: side, bottom: side, right: side };
};
// Title bar (row 1) used by every sheet
const styleTitleCell = (cell, size = 16, fill = PALETTE.titleFill, font = PALETTE.titleFont) => {
  cell.font = { bold: true, size, color: { argb: font } };
  cell.fill = solidFill(fill);
  cell.alignment = { vertical: "middle" };
};
// Column header cells
const styleHeaderCell = (cell) => {
  cell.font = { bold: true, color: { argb: PALETTE.headerFont } };
  cell.fill = solidFill(PALETTE.headerFill);
  cell.border = thinBorder();
  cell.alignment = { vertical: "middle", wrapText: true };
};

const PHONEBOOK_COLUMN_GROUPS = [
  {
    title: "Personal Details",
    start: "Prefix",
    end: "Category",
    fill: "FFDCE6F0",
    font: "FF2E4A62",
  },
  {
    title: "Business Ownership Details",
    start: "Company name",
    end: "Website",
    fill: "FFE7E2EE",
    font: "FF4B3F66",
  },
  {
    title: "Phone and Emails",
    start: "Primary country code",
    end: "Other email",
    fill: "FFDDEBE5",
    font: "FF2F5D50",
  },
  {
    title: "Emergency Contacts",
    start: "Emergency 1 country code",
    end: "Emergency 3 profession",
    fill: "FFF2E7D8",
    font: "FF7A5530",
  },
];

const stylePhoneBookHeaders = (sheet, headers) => {
  const endColumn = headers.length;
  const groupRow = sheet.getRow(3);
  groupRow.height = 24;
  PHONEBOOK_COLUMN_GROUPS.forEach(({ title, start, end, fill, font }) => {
    const startColumn = headers.indexOf(start) + 1;
    const endGroupColumn = headers.indexOf(end) + 1;
    sheet.mergeCells(3, startColumn, 3, endGroupColumn);
    const groupCell = sheet.getCell(3, startColumn);
    groupCell.value = title;
    groupCell.font = { bold: true, color: { argb: font } };
    groupCell.fill = solidFill(fill);
    groupCell.border = thinBorder();
    groupCell.alignment = { horizontal: "center", vertical: "middle" };
  });
  if (headers.includes("Import status")) {
    const startColumn = headers.indexOf("Import status") + 1;
    sheet.mergeCells(3, startColumn, 3, endColumn);
    const groupCell = sheet.getCell(3, startColumn);
    groupCell.value = "Import Review";
    groupCell.font = { bold: true, color: { argb: PALETTE.reviewFont } };
    groupCell.fill = solidFill(PALETTE.reviewFill);
    groupCell.border = thinBorder();
    groupCell.alignment = { horizontal: "center", vertical: "middle" };
  }

  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 34;
  headerRow.eachCell(styleHeaderCell);
  return headerRow;
};

const addPhoneBookReferenceSheet = (workbook, lookupData) => {
  const lookupSheet = workbook.addWorksheet("Reference values", {
    views: [{ state: "frozen", ySplit: 2 }],
  });
  const lookupEndColumn = columnName(
    Math.max(...LOOKUP_COLUMNS.map(({ column }) => column)),
  );
  lookupSheet.mergeCells(`A1:${lookupEndColumn}1`);
  lookupSheet.getCell("A1").value =
    "Reference values — use these exact values in editable contact sheets";
  styleTitleCell(lookupSheet.getCell("A1"), 15);
  lookupSheet.getRow(1).height = 26;
  LOOKUP_COLUMNS.forEach(({ key, name, title, column }) => {
    const values = listValues(lookupData?.[key]);
    const header = lookupSheet.getCell(2, column);
    header.value = title;
    styleHeaderCell(header);
    values.forEach((value, index) => {
      lookupSheet.getCell(index + 3, column).value = value;
    });
    if (name) {
      const endRow = Math.max(3, values.length + 2);
      workbook.definedNames.add(
        `'Reference values'!$${columnName(column)}$3:$${columnName(column)}$${endRow}`,
        name,
      );
    }
    lookupSheet.getColumn(column).width = title.includes("ID") ? 16 : 24;
  });
  const referenceEndRow = Math.max(
    2,
    ...LOOKUP_COLUMNS.map(({ key }) => (lookupData?.[key] || []).length + 2),
  );
  lookupSheet.autoFilter = `A2:${lookupEndColumn}${referenceEndRow}`;
};

// Hidden "CityAreas" sheet: one column per city (row 1 = city, rows 2+ = its areas).
// The Area dropdown looks up the row's City here, so it lists only that city's areas.
const CITY_AREAS_SHEET = "CityAreas";
const CITY_AREAS_MAX_ROWS = 200;
const addCityAreasSheet = (workbook, cityAreas) => {
  const cities = Object.keys(cityAreas || {});
  if (!cities.length) return false;
  const sheet = workbook.addWorksheet(CITY_AREAS_SHEET, { state: "hidden" });
  cities.forEach((city, index) => {
    sheet.getCell(1, index + 1).value = city;
    listValues(cityAreas[city]).forEach((area, row) => {
      sheet.getCell(row + 2, index + 1).value = area;
    });
  });
  return true;
};
// Area list for one row: the areas under the City typed/selected in that row.
// (A blank or unknown City gives an empty list: choose the City first.)
const cityAreaFormula = (cityCell) => {
  const column = `MATCH(${cityCell},${CITY_AREAS_SHEET}!$1:$1,0)-1`;
  const start = `${CITY_AREAS_SHEET}!$A$2`;
  return `OFFSET(${start},0,${column},MAX(1,COUNTA(OFFSET(${start},0,${column},${CITY_AREAS_MAX_ROWS},1))),1)`;
};

const applyPhoneBookDropdowns = (
  sheet,
  headers,
  firstRow,
  lastRow,
  { dependentAreas = false } = {},
) => {
  const cityColumn = columnName(headers.indexOf("City") + 1);
  LOOKUP_COLUMNS.forEach(({ key, name }) => {
    if (!name) return;
    headers.forEach((header, headerIndex) => {
      const needsValidation =
        (key === "prefixes" && header === "Prefix") ||
        (key === "genders" && header === "Gender") ||
        (key === "branches" && header === "Home branch") ||
        (key === "customerTypes" && header === "Customer type") ||
        (key === "countryCodes" && header.endsWith("country code")) ||
        (key === "cities" && header === "City") ||
        (key === "areas" && header === "Area") ||
        (key === "yesNo" && header.endsWith("WhatsApp")) ||
        (key === "maritalStatuses" && header === "Marital status") ||
        (key === "categories" && header === "Category") ||
        (key === "companyTypes" && header === "Company type") ||
        (key === "relationships" && header.endsWith("relationship"));
      if (!needsValidation) return;

      const excelColumn = columnName(headerIndex + 1);
      if (key === "areas" && dependentAreas && headers.includes("City")) {
        for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
          sheet.getCell(`${excelColumn}${rowNumber}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [cityAreaFormula(`$${cityColumn}${rowNumber}`)],
            showErrorMessage: true,
            errorTitle: "Choose an area of the selected city",
            error: "Select the City first, then pick one of its areas from the dropdown.",
          };
        }
        return;
      }
      for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
        sheet.getCell(`${excelColumn}${rowNumber}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`=${name}`],
          showErrorMessage: true,
          errorTitle: "Choose a listed value",
          error: "Select a value from the dropdown list.",
        };
      }
    });
  });
};

export const createPhoneBookLookups = ({
  countries = [],
  branches = [],
  customerTypes = [],
  maritalStatuses = [],
  companyTypes = [],
  relationships = [],
  cityAreas = {},
} = {}) => ({
  prefixes: ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."],
  genders: ["Female", "Male"],
  branches: branches.map(branchName).filter(Boolean),
  customerTypes: customerTypes.map(getCustomerTypeName).filter(Boolean),
  countries: countries.map(countryName).filter(Boolean),
  countryCodes: countries.map(countryMobileCode).filter(Boolean),
  cities: Object.keys(cityAreas),
  cityAreas,
  areas: [...new Set(Object.values(cityAreas).flat())],
  yesNo: ["Yes", "No"],
  // maritalStatuses: [
  //   "Single",
  //   "Married",
  //   "Divorced",
  //   "Widowed",
  //   "Separated",
  //   "Prefer not to say",
  // ],
  maritalStatuses: maritalStatuses.map(getMaritalStatusName).filter(Boolean),
  categories: [
    // "Customer",
    // "VIP",
    // "VVIP",
    // "Holiday",
    // "Visa",
    // "Air ticket",
    // "Corporate",
    // "Supplier",
    // "Other",
  ],
  relationships: relationships.map(relationName).filter(Boolean),
  companyTypes: companyTypes.map(getCompanyTypeName).filter(Boolean),
});

export async function buildPhoneBookWorkbook(rows, lookupData) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Girikand CRM";
  workbook.subject = "Phonebook import and export";
  workbook.title = "Phonebook contacts";

  const sheet = workbook.addWorksheet("Phonebook", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 4 }],
  });
  const endColumn = columnName(PHONEBOOK_WORKBOOK_HEADERS.length);
  sheet.mergeCells(`A1:${endColumn}1`);
  sheet.getCell("A1").value = "Girikand CRM — Phonebook contacts";
  styleTitleCell(sheet.getCell("A1"), 16);
  sheet.getRow(1).height = 28;
  sheet.mergeCells(`A2:${endColumn}2`);
  sheet.getCell("A2").value =
    "Use the dropdowns where provided. Keep phone country code and number together. Add up to three emergency contacts.";
  sheet.getCell("A2").font = { italic: true, color: { argb: PALETTE.subtitleFont } };

  stylePhoneBookHeaders(sheet, PHONEBOOK_WORKBOOK_HEADERS);
  sheet.autoFilter = `A4:${endColumn}${Math.max(4, rows.length + 4)}`;
  sheet.columns = PHONEBOOK_WORKBOOK_HEADERS.map((header) => ({
    key: header,
    width:
      header.includes("relative name") ||
      header === "First name" ||
      header === "Last name"
        ? 22
        : header.includes("country code") ||
            header === "Gender" ||
            header === "Prefix"
          ? 14
          : 18,
  }));
  PHONEBOOK_WORKBOOK_HEADERS.forEach((header, index) => {
    if (/date|since/i.test(header))
      sheet.getColumn(index + 1).numFmt = "yyyy-mm-dd";
    if (/phone|country code/i.test(header))
      sheet.getColumn(index + 1).numFmt = "@";
  });
  rows.forEach((row) => {
    const values = PHONEBOOK_WORKBOOK_HEADERS.map(
      (header) => row[header] ?? null,
    );
    sheet.addRow(values);
  });

  addPhoneBookReferenceSheet(workbook, lookupData);
  const dependentAreas = addCityAreasSheet(workbook, lookupData?.cityAreas);
  applyPhoneBookDropdowns(
    sheet,
    PHONEBOOK_WORKBOOK_HEADERS,
    5,
    Math.max(1004, rows.length + 4),
    { dependentAreas },
  );
  return workbook.xlsx.writeBuffer();
}

export async function parsePhoneBookWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  if (!workbook.worksheets.length)
    throw new Error("The workbook does not contain a Phonebook worksheet.");

  const dataSheets = [];
  for (const sheet of workbook.worksheets) {
    let headerRowNumber = 0;
    let headerColumns = new Map();
    for (
      let rowNumber = 1;
      rowNumber <= Math.min(sheet.rowCount, 10);
      rowNumber += 1
    ) {
      const row = sheet.getRow(rowNumber);
      const candidateColumns = new Map();
      row.eachCell((cell, columnNumber) => {
        const header = cellText(cell.value);
        if (header)
          candidateColumns.set(normalize(header), { header, columnNumber });
      });
      if (
        REQUIRED_HEADERS.every((header) =>
          candidateColumns.has(normalize(header)),
        )
      ) {
        headerRowNumber = rowNumber;
        headerColumns = candidateColumns;
        break;
      }
    }
    if (headerRowNumber) {
      dataSheets.push({ sheet, headerRowNumber, headerColumns });
    }
  }
  if (!dataSheets.length) {
    throw new Error(
      "The workbook is missing the required Phonebook column headers.",
    );
  }

  const records = [];
  for (const { sheet, headerRowNumber, headerColumns } of dataSheets) {
    for (
      let rowNumber = headerRowNumber + 1;
      rowNumber <= sheet.rowCount;
      rowNumber += 1
    ) {
      const row = sheet.getRow(rowNumber);
      const values = {};
      for (const { header, columnNumber } of headerColumns.values()) {
        values[header] = cellText(row.getCell(columnNumber).value, header);
      }
      if (Object.values(values).some((value) => value.trim())) {
        records.push({ sourceRow: rowNumber, sourceSheet: sheet.name, values });
      }
    }
  }
  return records;
}

export function mapPhoneBookWorkbookValues(
  values,
  {
    branches = [],
    customerTypes = [],
    companyTypes = [],
    countries = [],
    relationships = [],
    maritalStatuses = [],
    cityAreas = {},
  } = {},
) {
  const get = (header) => {
    const key = Object.keys(values).find(
      (candidate) => normalize(candidate) === normalize(header),
    );
    return String(values[key] ?? "").trim();
  };
  const required = [
    ["Prefix", "Prefix is required."],
    ["First name", "First name is required."],
    ["Last name", "Last name is required."],
    ["Gender", "Gender is required."],
    ["Home branch", "Home branch is required."],
  ];
  for (const [field, message] of required) {
    if (!get(field)) throw new Error(message);
  }

  const prefixOptions = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."];
  if (
    !prefixOptions.some(
      (value) => normalize(value) === normalize(get("Prefix")),
    )
  ) {
    throw new Error("Choose a valid prefix from the workbook dropdown.");
  }
  if (!["female", "male"].includes(normalize(get("Gender")))) {
    throw new Error("Choose a valid gender from the workbook dropdown.");
  }
  const branch = branches.find(
    (item) => normalize(branchName(item)) === normalize(get("Home branch")),
  );
  if (!branch)
    throw new Error("Choose a valid home branch from the workbook dropdown.");
  const customerTypeLabel = get("Customer type");
  const customerType = customerTypeLabel
    ? customerTypes.find(
        (item) =>
          normalize(getCustomerTypeName(item)) === normalize(customerTypeLabel),
      )
    : null;
  if (customerTypeLabel && !customerType) {
    throw new Error("Choose a valid customer type from the workbook dropdown.");
  }

  const companyTypeLabel = get("Company type");
  const companyType = companyTypeLabel
    ? companyTypes.find(
        (item) =>
          normalize(getCompanyTypeName(item)) === normalize(companyTypeLabel),
      )
    : null;
  if (companyTypeLabel && !companyType) {
    throw new Error("Choose a valid company type from the workbook dropdown.");
  }

  const countryCodes = new Set(
    countries.map(countryMobileCode).map(digits).filter(Boolean),
  );
  const phoneRows = PHONEBOOK_TYPES.map((type) => {
    const countryCode = get(`${type} country code`);
    const number = get(`${type} phone`);
    if (number && !/^[\d\s()+-]+$/.test(number)) {
      throw new Error(
        `${type} phone: use digits, spaces, dashes, or brackets only.`,
      );
    }
    const result = validatePhonePair(countryCode, number);
    if (!result.valid) throw new Error(`${type} phone: ${result.message}`);
    if (result.countryCode && !countryCodes.has(digits(result.countryCode))) {
      throw new Error(
        `${type} phone: choose a country code from the workbook dropdown.`,
      );
    }
    const whatsapp = get(`${type} WhatsApp`);
    if (
      whatsapp &&
      !["yes", "no", "true", "false", "1", "0"].includes(normalize(whatsapp))
    ) {
      throw new Error(
        `${type} WhatsApp: choose Yes or No from the workbook dropdown.`,
      );
    }
    return {
      type,
      number: result.phone || "",
      countryCode: result.countryCode || "",
      whatsapp: ["yes", "true", "1"].includes(normalize(whatsapp)),
      email: get(`${type} email`),
    };
  });
  const primary = phoneRows[0];
  if (!primary.countryCode || !primary.number) {
    throw new Error(
      "Primary phone country code and phone number are required.",
    );
  }
  for (const row of phoneRows) {
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      throw new Error(`Enter a valid ${row.type.toLowerCase()} email address.`);
    }
  }

  const emergencyContacts = [];
  for (const slot of EMERGENCY_CONTACT_SLOTS) {
    const countryCode = get(`Emergency ${slot} country code`);
    const phone = get(`Emergency ${slot} phone`);
    const relativeName = get(`Emergency ${slot} relative name`);
    const relationship = get(`Emergency ${slot} relationship`);
    const profession = get(`Emergency ${slot} profession`);
    if (
      ![countryCode, phone, relativeName, relationship, profession].some(
        Boolean,
      )
    )
      continue;

    if (phone && !/^[\d\s()+-]+$/.test(phone)) {
      throw new Error(
        `Emergency contact ${slot}: use digits, spaces, dashes, or brackets only.`,
      );
    }
    const result = validatePhonePair(countryCode, phone);
    if (!result.valid)
      throw new Error(`Emergency contact ${slot}: ${result.message}`);
    if (!result.countryCode || !result.phone) {
      throw new Error(
        `Emergency contact ${slot}: country code and phone are required.`,
      );
    }
    if (!countryCodes.has(digits(result.countryCode))) {
      throw new Error(
        `Emergency contact ${slot}: choose a country code from the workbook dropdown.`,
      );
    }
    if (!relativeName)
      throw new Error(`Emergency contact ${slot}: relative name is required.`);
    if (relativeName.length > 150)
      throw new Error(
        `Emergency contact ${slot}: name must be 150 characters or fewer.`,
      );
    const relation = relationships.find(
      (item) =>
        normalize(relationName(item)) === normalize(relationship) ||
        normalize(relationCode(item)) === normalize(relationship),
    );
    if (!relation)
      throw new Error(
        `Emergency contact ${slot}: choose a valid relationship from the workbook dropdown.`,
      );
    if (profession.length > 100)
      throw new Error(
        `Emergency contact ${slot}: profession must be 100 characters or fewer.`,
      );
    emergencyContacts.push({
      countryCode: result.countryCode,
      phone: result.phone,
      relativeName,
      relationCode: relationCode(relation),
      relationName: relationName(relation),
      profession,
    });
  }

  // const maritalStatus = get("Marital status");
  // const allowedMaritalStatuses = [
  //   "Single",
  //   "Married",
  //   "Divorced",
  //   "Widowed",
  //   "Separated",
  //   "Prefer not to say",
  // ];
  // if (
  //   maritalStatus &&
  //   !allowedMaritalStatuses.some(
  //     (value) => normalize(value) === normalize(maritalStatus),
  //   )
  // ) {
  //   throw new Error(
  //     "Choose a valid marital status from the workbook dropdown.",
  //   );
  // }

  //Marital status 
  const maritalStatusLabel = get("Marital status");
const maritalStatusItem = maritalStatusLabel
  ? maritalStatuses.find(
      (item) => normalize(getMaritalStatusName(item)) === normalize(maritalStatusLabel),
    )
  : null;
if (maritalStatusLabel && !maritalStatusItem) {
  throw new Error("Choose a valid marital status from the workbook dropdown.");
}
  const category = get("Category");
  const allowedCategories = [
    "Customer",
    "VIP",
    "VVIP",
    "Holiday",
    "Visa",
    "Air ticket",
    "Corporate",
    "Supplier",
    "Other",
  ];
  if (
    category &&
    !allowedCategories.some((value) => normalize(value) === normalize(category))
  ) {
    throw new Error("Choose a valid category from the workbook dropdown.");
  }
  const companyDetails = {
    companyName: get("Company name"),
    legalName: get("Legal / registered company name"),
    gstNumber: get("GST number").toUpperCase(),
    panNumber: get("PAN number").toUpperCase(),
    companyType: companyType ? String(companyType.id ?? companyType.Id) : "",
    companyEmail: get("Company email"),
    companyPhone: get("Company phone"),
    website: get("Website"),
  };
  if (
    !companyDetails.companyName &&
    Object.values(companyDetails).some((value) => String(value).trim())
  ) {
    throw new Error(
      "Company name is required when Business Ownership Details are provided.",
    );
  }
  // Area must be one of the chosen City's areas (same rule as the Area dropdown)
  const city = get("City");
  const area = get("Area");
  if (area) {
    const cityKey = Object.keys(cityAreas || {}).find(
      (candidate) => normalize(candidate) === normalize(city),
    );
    if (!city) throw new Error("Select the City before the Area.");
    if (
      cityKey &&
      !(cityAreas[cityKey] || []).some((item) => normalize(item) === normalize(area))
    ) {
      throw new Error(`Area "${area}" is not in ${cityKey}. Choose an area of the selected city.`);
    }
  }
  const dateOfBirth = get("Date of birth");
  if (dateOfBirth) {
    const parsedDate = new Date(`${dateOfBirth}T00:00:00`);
    if (Number.isNaN(parsedDate.getTime()))
      throw new Error("Enter date of birth as a valid date.");
    if (parsedDate.getTime() > Date.now())
      throw new Error("Date of birth cannot be in the future.");
  }

  return {
    prefix: get("Prefix"),
    firstName: get("First name"),
    middleName: get("Middle name"),
    lastName: get("Last name"),
    gender: get("Gender"),
    dateOfBirth,
    homeBranchId: branch.id ?? branch.Id,
    customerType: customerType ? (customerType.id ?? customerType.Id) : null,
    company: get("Company"),
    designation: get("Designation"),
    industry: get("Industry"),
    department: get("Department"),
    customerSince: get("Customer since") || "",
    city,
    area,
    // maritalStatus,
    maritalStatus: maritalStatusItem ? (maritalStatusItem.id ?? maritalStatusItem.Id) : null,
    source: get("Source"),
    userId: get("Customer ID"),
    category,
    companyDetails,
    phones: phoneRows.map(({ type, number, countryCode, whatsapp }) => ({
      type,
      number,
      countryCode,
      whatsapp,
    })),
    emails: phoneRows.map(({ type, email }) => ({ type, email })),
    emergencyContacts,
  };
}

export async function buildPhoneBookFailureWorkbook(
  failures,
  { createdCount = 0, updatedCount = 0, lookupData = {} } = {},
) {
  const workbook = new ExcelJS.Workbook();
  const inputErrorCount = failures.filter(
    (failure) => failure.type === "error",
  ).length;
  const duplicateCount = failures.filter(
    (failure) => failure.type === "duplicate",
  ).length;
  const summarySheet = workbook.addWorksheet("Import summary", {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  const summaryEndColumn = columnName(7);
  summarySheet.mergeCells(`A1:${summaryEndColumn}1`);
  summarySheet.getCell("A1").value = "Phonebook import results";
  styleTitleCell(summarySheet.getCell("A1"), 16);
  summarySheet.mergeCells(`A2:${summaryEndColumn}2`);
  summarySheet.getCell("A2").value =
    `Created: ${createdCount}  |  Updated: ${updatedCount}  |  Input errors: ${inputErrorCount}  |  Duplicates: ${duplicateCount}`;
  summarySheet.getCell("A2").font = { bold: true, color: { argb: PALETTE.headerFont } };
  summarySheet.getRow(2).height = 24;
  const summaryHeaders = [
    "Issue type",
    "Contact name",
    "Primary phone",
    "Source sheet",
    "Source row",
    "Import status",
    "What needs attention",
  ];
  summarySheet.addRow([]);
  const summaryHeaderRow = summarySheet.addRow(summaryHeaders);
  summaryHeaderRow.height = 30;
  summaryHeaderRow.eachCell(styleHeaderCell);
  const valueFor = (failure, header) => {
    const key = Object.keys(failure.values || {}).find(
      (candidate) => normalize(candidate) === normalize(header),
    );
    return key ? String(failure.values[key] ?? "").trim() : "";
  };
  failures.forEach((failure) => {
    const name = [
      valueFor(failure, "Prefix"),
      valueFor(failure, "First name"),
      valueFor(failure, "Middle name"),
      valueFor(failure, "Last name"),
    ]
      .filter(Boolean)
      .join(" ");
    const countryCode = valueFor(failure, "Primary country code");
    const primaryPhone = valueFor(failure, "Primary phone");
    summarySheet.addRow([
      failure.type === "duplicate" ? "Duplicate phone" : "Input error",
      name,
      [countryCode, primaryPhone].filter(Boolean).join(" "),
      failure.sourceSheet || "",
      failure.sourceRow ?? "",
      failure.result || "Failed",
      failure.message || "",
    ]);
  });
  summarySheet.columns = [
    { width: 18 },
    { width: 30 },
    { width: 23 },
    { width: 18 },
    { width: 12 },
    { width: 32 },
    { width: 70 },
  ];
  summarySheet.autoFilter = `A4:${summaryEndColumn}${Math.max(
    4,
    summarySheet.rowCount,
  )}`;

  const reportHeaders = [
    ...PHONEBOOK_WORKBOOK_HEADERS,
    "Import status",
    "Reason",
    "Source sheet",
    "Source row",
  ];
  const reportTypes = [
    { name: "Input errors", type: "error" },
    { name: "Duplicates", type: "duplicate" },
  ];
  const reportSheets = [];

  reportTypes.forEach(({ name, type }) => {
    const sheet = workbook.addWorksheet(name, {
      views: [{ state: "frozen", xSplit: 4, ySplit: 4 }],
    });
    reportSheets.push(sheet);
    const reportEndColumn = columnName(reportHeaders.length);
    sheet.mergeCells(`A1:${reportEndColumn}1`);
    sheet.getCell("A1").value = `${name} — correct the row values, then re-import this workbook`;
    styleTitleCell(
      sheet.getCell("A1"),
      14,
      type === "duplicate" ? PALETTE.duplicateFill : PALETTE.errorFill,
      type === "duplicate" ? PALETTE.duplicateFont : PALETTE.errorFont,
    );
    sheet.getRow(1).height = 28;
    sheet.mergeCells(`A2:${reportEndColumn}2`);
    sheet.getCell("A2").value =
      "Use dropdowns where provided; lookup values are on the Reference values sheet. Import status and reason are for reference.";
    sheet.getCell("A2").font = { italic: true, color: { argb: PALETTE.subtitleFont } };
    stylePhoneBookHeaders(sheet, reportHeaders);
    sheet.columns = reportHeaders.map((header) => ({
      width:
        header === "Reason"
          ? 55
          : header === "Source sheet" || header === "Import status"
            ? 20
            : header.includes("relative name") ||
                header === "First name" ||
                header === "Last name"
              ? 22
              : 18,
    }));
    // Same cell formats as the template. Without "@" (text), Excel turns a picked
    // "+91" into the number 91, which then fails the dropdown's own check.
    reportHeaders.forEach((header, index) => {
      if (/date|since/i.test(header)) sheet.getColumn(index + 1).numFmt = "yyyy-mm-dd";
      if (/phone|country code/i.test(header)) sheet.getColumn(index + 1).numFmt = "@";
    });

    failures
      .filter((failure) => failure.type === type)
      .forEach((failure) => {
        const rowValues = PHONEBOOK_WORKBOOK_HEADERS.map((header) => {
          const valueKey = Object.keys(failure.values || {}).find(
            (key) => normalize(key) === normalize(header),
          );
          return valueKey ? failure.values[valueKey] : null;
        });
        sheet.addRow([
          ...rowValues,
          failure.result || (type === "duplicate" ? "Duplicate" : "Failed"),
          failure.message || "",
          failure.sourceSheet || "",
          failure.sourceRow ?? "",
        ]);
      });

    sheet.autoFilter = `A4:${reportEndColumn}${Math.max(4, sheet.rowCount)}`;
  });
  addPhoneBookReferenceSheet(workbook, lookupData);
  const dependentAreas = addCityAreasSheet(workbook, lookupData?.cityAreas);
  reportSheets.forEach((sheet) => {
    applyPhoneBookDropdowns(
      sheet,
      reportHeaders,
      5,
      Math.max(1004, sheet.rowCount),
      { dependentAreas },
    );
  });
  return workbook.xlsx.writeBuffer();
}
