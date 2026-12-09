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
  // "Source", "Customer ID" and "Category" columns removed (no longer used)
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
  { key: "yesNo", name: "PhonebookYesNo", title: "WhatsApp", column: 11 },
  {
    key: "companyTypes",
    name: "PhonebookCompanyTypes",
    title: "Company Type",
    column: 12,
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
  errorFill: "FFF8D4D4",
  errorFont: "FF9B2C2C",
  duplicateFill: "FFFBE3BF",
  duplicateFont: "FF8A5214",
  successFill: "FFD4EDDA",
  successFont: "FF22663A",
  // template headers: dropdown columns get a blue tint, mandatory note in red
  listHeaderFill: "FFDCEBF7",
  listNoteFont: "FF1D5FBF",
  mandatoryFont: "FFC62828",
};

// Import report (results workbook): a bit brighter than the template, so the
// columns, rows and sheets are easy to tell apart.
const REPORT = {
  titleFill: "FF1D5B87",
  titleFont: "FFFFFFFF",
  headerFill: "FFD6E6F4",
  headerFont: "FF163F5E",
  headerRule: "FF1D5B87",
  band: "FFF3F8FC",
  updatedFill: "FFDCEBFA",
  updatedFont: "FF1D5B87",
  tabSummary: "FF1D5B87",
  tabImported: "FF3C9A5F",
  tabErrors: "FFD9534F",
  tabDuplicates: "FFE39A2D",
};
// Report column headers: tinted blue, bold, strong rule under the row
const styleReportHeaderRow = (row) => {
  row.height = 30;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: REPORT.headerFont } };
    cell.fill = solidFill(REPORT.headerFill);
    cell.border = {
      ...thinBorder(),
      bottom: { style: "medium", color: { argb: REPORT.headerRule } },
    };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
};
// Report data rows: grid lines on every cell and light banding on alternate rows
const styleReportBody = (sheet, firstRow, columnCount) => {
  for (let rowNumber = firstRow; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const banded = (rowNumber - firstRow) % 2 === 1;
    for (let column = 1; column <= columnCount; column += 1) {
      const cell = sheet.getCell(rowNumber, column);
      cell.border = thinBorder();
      if (banded) cell.fill = solidFill(REPORT.band);
      cell.alignment = { vertical: "top", wrapText: true };
    }
  }
};
// Coloured "pill" cell for a status (Created, Updated, Input error, ...)
const styleTagCell = (cell, fill, font) => {
  cell.fill = solidFill(fill);
  cell.font = { bold: true, color: { argb: font } };
  cell.alignment = { horizontal: "center", vertical: "top" };
};
const reportTimestamp = () =>
  new Date().toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
    end: "Marital status",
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
  // Report sheets: "Import Review" (status + reason) and "Source" (where the row came from)
  [
    ["Import status", "Reason", "Import Review"],
    ["Source sheet", "Source row", "Source in uploaded workbook"],
  ].forEach(([start, end, title]) => {
    if (!headers.includes(start) || !headers.includes(end)) return;
    const startColumn = headers.indexOf(start) + 1;
    sheet.mergeCells(3, startColumn, 3, headers.indexOf(end) + 1);
    const groupCell = sheet.getCell(3, startColumn);
    groupCell.value = title;
    groupCell.font = { bold: true, color: { argb: PALETTE.reviewFont } };
    groupCell.fill = solidFill(PALETTE.reviewFill);
    groupCell.border = thinBorder();
    groupCell.alignment = { horizontal: "center", vertical: "middle" };
  });

  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  // tall enough for long names that wrap (e.g. "Legal / registered company name")
  // plus the "(Mandatory)" / "Select from list" line
  headerRow.height = 80;
  headerRow.eachCell(styleHeaderCell);
  // Second header line: "(Mandatory)" in red, and "Select from list" on dropdown columns
  // (blue header). Columns without a note are free text. Import reads only the first line.
  headers.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    const listKey = dropdownKeyFor(header);
    const notes = [];
    if (REQUIRED_HEADERS.includes(header)) {
      notes.push({ text: "(Mandatory)", font: { bold: true, size: 9, color: { argb: PALETTE.mandatoryFont } } });
    }
    if (listKey) {
      cell.fill = solidFill(PALETTE.listHeaderFill);
      notes.push({
        text: listKey === "countryCodes" ? "▼ Type 91 or select" : "▼ Select from list",
        font: { size: 9, color: { argb: PALETTE.listNoteFont } },
      });
    }
    if (!notes.length) return;
    cell.value = {
      richText: [
        { text: header, font: { bold: true, color: { argb: PALETTE.headerFont } } },
        ...notes.map((note, noteIndex) => ({ ...note, text: `${noteIndex ? "  " : "\n"}${note.text}` })),
      ],
    };
  });
  return headerRow;
};

const addPhoneBookReferenceSheet = async (workbook, lookupData) => {
  const lookupSheet = workbook.addWorksheet("Reference values", {
    views: [{ state: "frozen", ySplit: 2 }],
  });
  const lookupEndColumn = columnName(
    Math.max(...LOOKUP_COLUMNS.map(({ column }) => column)),
  );
  lookupSheet.mergeCells(`A1:${lookupEndColumn}1`);
  lookupSheet.getCell("A1").value =
    "Reference values — DO NOT edit, rename or delete this sheet. The dropdowns read their values from here.";
  styleTitleCell(lookupSheet.getCell("A1"), 14, PALETTE.errorFill, PALETTE.errorFont);
  lookupSheet.getRow(1).height = 28;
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
  // Locked against accidental edits (no password: Review > Unprotect Sheet still works)
  await lookupSheet.protect("", {
    selectLockedCells: true,
    selectUnlockedCells: true,
    autoFilter: true,
    sort: true,
  });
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

// Which Reference values list (LOOKUP_COLUMNS key) feeds a column's dropdown; null = free text
const dropdownKeyFor = (header) => {
  if (header === "Prefix") return "prefixes";
  if (header === "Gender") return "genders";
  if (header === "Home branch") return "branches";
  if (header === "Customer type") return "customerTypes";
  if (header.endsWith("country code")) return "countryCodes";
  if (header === "City") return "cities";
  if (header === "Area") return "areas";
  if (header.endsWith("WhatsApp")) return "yesNo";
  if (header === "Marital status") return "maritalStatuses";
  if (header === "Company type") return "companyTypes";
  if (header.endsWith("relationship")) return "relationships";
  return null;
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
      if (dropdownKeyFor(header) !== key) return;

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
      // Country code: the list is long, so typing is allowed too ("91" -> "+91" on import,
      // where the code is still checked against the country list).
      const validation =
        key === "countryCodes"
          ? {
              type: "list",
              allowBlank: true,
              formulae: [`=${name}`],
              showErrorMessage: false,
              showInputMessage: true,
              promptTitle: "Country code",
              prompt: "Type the code, e.g. 91 (the + is added on import), or pick from the list. +91 is at the top.",
            }
          : {
              type: "list",
              allowBlank: true,
              formulae: [`=${name}`],
              showErrorMessage: true,
              errorTitle: "Choose a listed value",
              error: "Select a value from the dropdown list.",
            };
      for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
        sheet.getCell(`${excelColumn}${rowNumber}`).dataValidation = { ...validation };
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
} = {}) => {
  // India (+91) first: it is the most used code, so it is at the top of the dropdown
  const isIndia = (country) => digits(countryMobileCode(country)) === "91";
  const orderedCountries = [
    ...countries.filter(isIndia),
    ...countries.filter((country) => !isIndia(country)),
  ];
  return {
  prefixes: ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."],
  genders: ["Female", "Male"],
  branches: branches.map(branchName).filter(Boolean),
  customerTypes: customerTypes.map(getCustomerTypeName).filter(Boolean),
  countries: orderedCountries.map(countryName).filter(Boolean),
  countryCodes: orderedCountries.map(countryMobileCode).filter(Boolean),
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
  relationships: relationships.map(relationName).filter(Boolean),
  companyTypes: companyTypes.map(getCompanyTypeName).filter(Boolean),
  };
};

// ---------------------------------------------------------------------------
// "How to fill" sheet (first sheet of the template / export): every section and
// field of a Phonebook row, whether it is mandatory, how to enter it, an example
// and the rules checked on import. Built from PHONEBOOK_WORKBOOK_HEADERS and
// PHONEBOOK_COLUMN_GROUPS, so it follows any column change.
export const HOW_TO_FILL_SHEET_NAME = "How to fill";

// Examples and rules per field. Phone / emergency fields are keyed by their suffix.
const FIELD_GUIDE = {
  Prefix: ["Mr.", ""],
  "First name": ["Anita", ""],
  "Middle name": ["R.", ""],
  "Last name": ["Patil", ""],
  Gender: ["Female", ""],
  "Date of birth": ["1990-05-21", "Cannot be in the future."],
  "Home branch": ["Pune", "The branch the lead belongs to."],
  "Customer type": ["Holiday Maker", ""],
  Company: ["Infosys", "Where the person works."],
  Designation: ["Manager", ""],
  Industry: ["IT", ""],
  Department: ["Finance", ""],
  "Customer since": ["2021-01-15", ""],
  City: ["Pune", ""],
  Area: ["Kothrud", "Select the City first: the list shows only that city's areas."],
  "Marital status": ["Married", ""],
  "Company name": ["Patil Travels Pvt Ltd", "Required when any Business Ownership field is filled."],
  "Legal / registered company name": ["Patil Travels Private Limited", ""],
  "GST number": ["27ABCDE1234F1Z5", "15 characters."],
  "PAN number": ["ABCDE1234F", "10 characters: 5 letters, 4 digits, 1 letter."],
  "Company type": ["Private Limited", ""],
  "Company email": ["accounts@patiltravels.com", ""],
  "Company phone": ["020 2567 8900", ""],
  Website: ["www.patiltravels.com", ""],
  "country code": ["91", "Typed 91 becomes +91. Needed whenever the phone is filled."],
  phone: ["9876543210", "Digits only (spaces, dashes and brackets are allowed)."],
  WhatsApp: ["Yes", "Is this number on WhatsApp?"],
  email: ["anita@example.com", "Must be a valid email address."],
  "relative name": ["Ravi Patil", "Up to 150 characters."],
  relationship: ["Spouse", ""],
  profession: ["Engineer", "Up to 100 characters."],
};

const howToEnter = (header) => {
  const key = dropdownKeyFor(header);
  if (key === "countryCodes") return "Type the digits or select";
  if (key) return "Select from list";
  if (/date|since/i.test(header)) return "Type a date: yyyy-mm-dd";
  if (/phone$/i.test(header)) return "Type digits";
  if (/email$/i.test(header)) return "Type an email address";
  return "Type text";
};

// Rows of the guide: one per field; the repeated phone types and emergency
// contacts are shown once each (with all their columns) to keep it short.
const howToFillEntries = () => {
  const letterOf = (header) => columnName(PHONEBOOK_WORKBOOK_HEADERS.indexOf(header) + 1);
  const sections = PHONEBOOK_COLUMN_GROUPS.map((group) => {
    const start = PHONEBOOK_WORKBOOK_HEADERS.indexOf(group.start);
    const end = PHONEBOOK_WORKBOOK_HEADERS.indexOf(group.end);
    return { ...group, headers: PHONEBOOK_WORKBOOK_HEADERS.slice(start, end + 1), entries: [] };
  });
  sections.forEach((section) => {
    const isPhones = section.headers[0] === `${PHONEBOOK_TYPES[0]} country code`;
    const isEmergency = section.headers[0].startsWith("Emergency ");
    if (isPhones) {
      const suffixes = ["country code", "phone", "WhatsApp", "email"];
      suffixes.forEach((suffix) => {
        const header = `${PHONEBOOK_TYPES[0]} ${suffix}`;
        section.entries.push({ field: header, headers: [header], guideKey: suffix });
      });
      const others = PHONEBOOK_TYPES.slice(1);
      suffixes.forEach((suffix) => {
        section.entries.push({
          field: `${others.join(" / ")} ${suffix}`,
          headers: others.map((type) => `${type} ${suffix}`),
          guideKey: suffix,
          optionalNote: "Optional.",
        });
      });
      return;
    }
    if (isEmergency) {
      ["country code", "phone", "relative name", "relationship", "profession"].forEach((suffix) => {
        section.entries.push({
          field: `Emergency ${EMERGENCY_CONTACT_SLOTS.join(" / ")} ${suffix}`,
          headers: EMERGENCY_CONTACT_SLOTS.map((slot) => `Emergency ${slot} ${suffix}`),
          guideKey: suffix,
          optionalNote:
            suffix === "profession"
              ? "Optional."
              : "Required when any field of that emergency contact is filled.",
        });
      });
      return;
    }
    section.headers.forEach((header) =>
      section.entries.push({ field: header, headers: [header], guideKey: header }),
    );
  });
  return sections.map((section) => ({
    ...section,
    entries: section.entries.map((entry) => {
      const [example, rule] = FIELD_GUIDE[entry.guideKey] || ["", ""];
      return {
        ...entry,
        columns: entry.headers.map(letterOf).join(", "),
        mandatory: entry.headers.some((header) => REQUIRED_HEADERS.includes(header)),
        how: howToEnter(entry.headers[0]),
        example,
        rule: [entry.optionalNote, rule].filter(Boolean).join(" "),
      };
    }),
  }));
};

const addHowToFillSheet = (workbook) => {
  const sheet = workbook.addWorksheet(HOW_TO_FILL_SHEET_NAME, {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: REPORT.tabImported } },
  });
  const headers = ["Section", "Column", "Field", "Mandatory", "How to enter", "Example", "Rules checked on import"];
  const endColumn = columnName(headers.length);
  sheet.columns = [
    { width: 24 },
    { width: 14 },
    { width: 36 },
    { width: 12 },
    { width: 26 },
    { width: 28 },
    { width: 58 },
  ];

  sheet.mergeCells(`A1:${endColumn}1`);
  sheet.getCell("A1").value = "Phone Book Import — How to fill this template";
  styleTitleCell(sheet.getCell("A1"), 18, REPORT.titleFill, REPORT.titleFont);
  sheet.getRow(1).height = 36;

  addSheetInstructions(
    sheet,
    endColumn,
    [
      ["Steps", true],
      ["1.  Go to the Phonebook sheet and fill one contact per row, starting at row 5."],
      ["2.  Fill the four sections of each row, left to right: Personal Details, Business Ownership Details, Phone and Emails, Emergency Contacts (shown below)."],
      ["3.  Columns marked (Mandatory) in red must be filled. Blue headers marked ▼ Select from list have a dropdown; the others are free text."],
      ["4.  Save the file, then use Import in the Phone Book. You get a report with every row that was imported, and the rows to correct."],
      ["Do NOT edit, rename or delete the Reference values sheet: the dropdowns read their values from it.", true],
    ],
    112,
  );
  sheet.getRow(3).height = 8;

  const headerRow = sheet.addRow(headers);
  styleReportHeaderRow(headerRow);

  howToFillEntries().forEach((section) => {
    // section band: same colour as the section on the Phonebook sheet
    const band = sheet.addRow([
      `${section.title}  —  ${section.headers.length} column${section.headers.length === 1 ? "" : "s"} (${columnName(PHONEBOOK_WORKBOOK_HEADERS.indexOf(section.start) + 1)} to ${columnName(PHONEBOOK_WORKBOOK_HEADERS.indexOf(section.end) + 1)})`,
    ]);
    sheet.mergeCells(band.number, 1, band.number, headers.length);
    band.getCell(1).font = { bold: true, size: 12, color: { argb: section.font } };
    band.getCell(1).fill = solidFill(section.fill);
    band.getCell(1).border = thinBorder();
    band.getCell(1).alignment = { vertical: "middle" };
    band.height = 22;

    section.entries.forEach((entry, index) => {
      const row = sheet.addRow([
        index === 0 ? section.title : "",
        entry.columns,
        entry.field,
        entry.mandatory ? "Yes" : "No",
        entry.how,
        entry.example,
        entry.rule,
      ]);
      row.eachCell({ includeEmpty: true }, (cell, column) => {
        cell.border = thinBorder();
        cell.alignment = { vertical: "top", wrapText: true };
        if (index % 2 === 1) cell.fill = solidFill(REPORT.band);
        if (column === 1) cell.font = { bold: true, color: { argb: section.font } };
      });
      // the example is text, so "91" or a date shows exactly as typed
      row.getCell(6).numFmt = "@";
      const mandatoryCell = row.getCell(4);
      mandatoryCell.alignment = { horizontal: "center", vertical: "top" };
      mandatoryCell.font = entry.mandatory
        ? { bold: true, color: { argb: PALETTE.mandatoryFont } }
        : { color: { argb: PALETTE.subtitleFont } };
      if (entry.how.startsWith("Select") || entry.how.startsWith("Type the digits")) {
        row.getCell(5).font = { color: { argb: PALETTE.listNoteFont } };
      }
    });
  });

  const footer = sheet.addRow([]);
  footer.height = 8;
  const noteRow = sheet.addRow(["Re-import: rows with problems come back in the import report (Input errors / Duplicates sheets) with every problem listed. Correct them there and import that report file again."]);
  sheet.mergeCells(noteRow.number, 1, noteRow.number, headers.length);
  noteRow.getCell(1).font = { italic: true, color: { argb: PALETTE.subtitleFont } };
  noteRow.getCell(1).alignment = { wrapText: true, vertical: "top" };
  noteRow.height = 30;
};

export async function buildPhoneBookWorkbook(rows, lookupData) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Girikand CRM";
  workbook.subject = "Phonebook import and export";
  workbook.title = "Phonebook contacts";

  addHowToFillSheet(workbook);
  const sheet = workbook.addWorksheet("Phonebook", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 4 }],
  });
  const endColumn = columnName(PHONEBOOK_WORKBOOK_HEADERS.length);
  sheet.mergeCells(`A1:${endColumn}1`);
  sheet.getCell("A1").value = "Girikand CRM — Phonebook contacts";
  styleTitleCell(sheet.getCell("A1"), 16);
  sheet.getRow(1).height = 28;
  addSheetInstructions(
    sheet,
    endColumn,
    [
      ["How to fill: one contact per row, starting at row 5. The How to fill sheet lists every field with an example.", true],
      ["Columns marked (Mandatory) in red must be filled. Blue headers marked ▼ Select from list have a dropdown; all other columns are free text."],
      ["Country code: type the digits (e.g. 91), the + is added on import, or pick from the list (+91 is at the top). Keep each country code next to its phone number. Up to three emergency contacts."],
      ["Do NOT edit, rename or delete the Reference values sheet: every dropdown reads its values from it. It is locked to prevent accidental changes.", true],
    ],
    80,
  );

  stylePhoneBookHeaders(sheet, PHONEBOOK_WORKBOOK_HEADERS);
  // no filter arrows on this sheet: they looked like dropdowns on free-text columns
  sheet.columns = PHONEBOOK_WORKBOOK_HEADERS.map((header) => ({
    key: header,
    width:
      header.includes("relative name") ||
      header === "First name" ||
      header === "Last name"
        ? 22
        : header.includes("country code")
          ? 17
          : header === "Gender" || header === "Prefix"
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

  await addPhoneBookReferenceSheet(workbook, lookupData);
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
        // first line only: the second line holds "(Mandatory)" / "Select from list" notes
        const header = cellText(cell.value).split("\n")[0].trim();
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
  // Collect every problem in the row, so the report lists them all together
  // instead of one per import attempt.
  const errors = [];
  const fail = (message) => errors.push(message);

  const required = [
    ["Prefix", "Prefix is required."],
    ["First name", "First name is required."],
    ["Last name", "Last name is required."],
    ["Gender", "Gender is required."],
    ["Home branch", "Home branch is required."],
  ];
  for (const [field, message] of required) {
    if (!get(field)) fail(message);
  }

  const prefixOptions = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."];
  if (
    get("Prefix") &&
    !prefixOptions.some(
      (value) => normalize(value) === normalize(get("Prefix")),
    )
  ) {
    fail("Choose a valid prefix from the workbook dropdown.");
  }
  if (get("Gender") && !["female", "male"].includes(normalize(get("Gender")))) {
    fail("Choose a valid gender from the workbook dropdown.");
  }
  const branch = branches.find(
    (item) => normalize(branchName(item)) === normalize(get("Home branch")),
  );
  if (get("Home branch") && !branch)
    fail("Choose a valid home branch from the workbook dropdown.");
  const customerTypeLabel = get("Customer type");
  const customerType = customerTypeLabel
    ? customerTypes.find(
        (item) =>
          normalize(getCustomerTypeName(item)) === normalize(customerTypeLabel),
      )
    : null;
  if (customerTypeLabel && !customerType) {
    fail("Choose a valid customer type from the workbook dropdown.");
  }

  const companyTypeLabel = get("Company type");
  const companyType = companyTypeLabel
    ? companyTypes.find(
        (item) =>
          normalize(getCompanyTypeName(item)) === normalize(companyTypeLabel),
      )
    : null;
  if (companyTypeLabel && !companyType) {
    fail("Choose a valid company type from the workbook dropdown.");
  }

  const countryCodes = new Set(
    countries.map(countryMobileCode).map(digits).filter(Boolean),
  );
  const phoneRows = PHONEBOOK_TYPES.map((type) => {
    const countryCode = get(`${type} country code`);
    const number = get(`${type} phone`);
    let invalid = false;
    let result = null;
    if (number && !/^[\d\s()+-]+$/.test(number)) {
      fail(`${type} phone: use digits, spaces, dashes, or brackets only.`);
      invalid = true;
    } else {
      result = validatePhonePair(countryCode, number);
      if (!result.valid) {
        fail(`${type} phone: ${result.message}`);
        invalid = true;
      } else if (result.countryCode && !countryCodes.has(digits(result.countryCode))) {
        fail(`${type} phone: choose a country code from the workbook dropdown.`);
      }
    }
    const whatsapp = get(`${type} WhatsApp`);
    if (
      whatsapp &&
      !["yes", "no", "true", "false", "1", "0"].includes(normalize(whatsapp))
    ) {
      fail(`${type} WhatsApp: choose Yes or No from the workbook dropdown.`);
    }
    return {
      type,
      number: invalid ? "" : result.phone || "",
      countryCode: invalid ? "" : result.countryCode || "",
      whatsapp: ["yes", "true", "1"].includes(normalize(whatsapp)),
      email: get(`${type} email`),
      invalid,
    };
  });
  const primary = phoneRows[0];
  // (an invalid primary phone already has its own message)
  if (!primary.invalid && (!primary.countryCode || !primary.number)) {
    fail("Primary phone country code and phone number are required.");
  }
  for (const row of phoneRows) {
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      fail(`Enter a valid ${row.type.toLowerCase()} email address.`);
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

    let slotOk = true;
    const slotFail = (message) => {
      fail(`Emergency contact ${slot}: ${message}`);
      slotOk = false;
    };
    let result = null;
    if (phone && !/^[\d\s()+-]+$/.test(phone)) {
      slotFail("use digits, spaces, dashes, or brackets only.");
    } else {
      result = validatePhonePair(countryCode, phone);
      if (!result.valid) slotFail(result.message);
      else if (!result.countryCode || !result.phone)
        slotFail("country code and phone are required.");
      else if (!countryCodes.has(digits(result.countryCode)))
        slotFail("choose a country code from the workbook dropdown.");
    }
    if (!relativeName) slotFail("relative name is required.");
    else if (relativeName.length > 150)
      slotFail("name must be 150 characters or fewer.");
    const relation = relationships.find(
      (item) =>
        normalize(relationName(item)) === normalize(relationship) ||
        normalize(relationCode(item)) === normalize(relationship),
    );
    if (!relation)
      slotFail("choose a valid relationship from the workbook dropdown.");
    if (profession.length > 100)
      slotFail("profession must be 100 characters or fewer.");
    if (!slotOk) continue;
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
  fail("Choose a valid marital status from the workbook dropdown.");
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
    fail("Company name is required when Business Ownership Details are provided.");
  }
  // Area must be one of the chosen City's areas (same rule as the Area dropdown)
  const city = get("City");
  const area = get("Area");
  if (area) {
    const cityKey = Object.keys(cityAreas || {}).find(
      (candidate) => normalize(candidate) === normalize(city),
    );
    if (!city) fail("Select the City before the Area.");
    else if (
      cityKey &&
      !(cityAreas[cityKey] || []).some((item) => normalize(item) === normalize(area))
    ) {
      fail(`Area "${area}" is not in ${cityKey}. Choose an area of the selected city.`);
    }
  }
  const dateOfBirth = get("Date of birth");
  if (dateOfBirth) {
    const parsedDate = new Date(`${dateOfBirth}T00:00:00`);
    if (Number.isNaN(parsedDate.getTime()))
      fail("Enter date of birth as a valid date.");
    else if (parsedDate.getTime() > Date.now())
      fail("Date of birth cannot be in the future.");
  }

  // All problems of the row in one message (numbered when more than one)
  if (errors.length) {
    const error = new Error(
      errors.length === 1
        ? errors[0]
        : errors.map((message, index) => `${index + 1}. ${message}`).join("\n"),
    );
    error.messages = errors;
    throw error;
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

// "Imported Successfully" sheet of the import report: one row per workbook row that
// was saved, so users can cross-check the import against their file. Read-only:
// it is not picked up again on re-import (it has no Phonebook column headers).
export const IMPORTED_SHEET_NAME = "Imported Successfully";
const IMPORTED_HEADERS = [
  "Result",
  "Lead ID",
  "Contact name",
  "Primary phone",
  "Primary email",
  "Address (Area, City)",
  "Home branch",
  "Personal details",
  "Phones",
  "Emails",
  "Company details",
  "Emergency contacts",
  "Source sheet",
  "Source row",
  "Note",
];
const IMPORTED_SECTION_COLUMNS = [8, 9, 10, 11, 12];

// Totals per section over fully imported rows (partly imported rows are not counted)
const importedSectionTotals = (imported) =>
  imported
    .filter((row) => !row.partial)
    .reduce(
      (totals, row) => ({
        leads: totals.leads + 1,
        phones: totals.phones + (Number(row.phones) || 0),
        emails: totals.emails + (Number(row.emails) || 0),
        companies: totals.companies + (Number(row.companies) || 0),
        emergencyContacts:
          totals.emergencyContacts + (Number(row.emergencyContacts) || 0),
      }),
      { leads: 0, phones: 0, emails: 0, companies: 0, emergencyContacts: 0 },
    );

// Row 2 of each report sheet: what the sheet shows and what to do with it
const addSheetInstructions = (sheet, endColumn, lines, height) => {
  sheet.mergeCells(`A2:${endColumn}2`);
  const cell = sheet.getCell("A2");
  cell.value = {
    richText: lines.map(([text, bold], index) => ({
      text: `${index ? "\n" : ""}${text}`,
      font: { bold: Boolean(bold), size: 10, color: { argb: PALETTE.headerFont } },
    })),
  };
  cell.alignment = { vertical: "top", wrapText: true };
  cell.fill = solidFill(REPORT.band);
  sheet.getRow(2).height = height;
};

function addImportedSheet(workbook, imported, sourceFileName = "") {
  const sheet = workbook.addWorksheet(IMPORTED_SHEET_NAME, {
    views: [{ state: "frozen", ySplit: 4 }],
    properties: { tabColor: { argb: REPORT.tabImported } },
  });
  const endColumn = columnName(IMPORTED_HEADERS.length);
  sheet.mergeCells(`A1:${endColumn}1`);
  sheet.getCell("A1").value = `Imported Successfully — ${imported.length} lead${imported.length === 1 ? "" : "s"} saved to the CRM`;
  styleTitleCell(sheet.getCell("A1"), 15, PALETTE.successFill, PALETTE.successFont);
  sheet.getRow(1).height = 30;
  addSheetInstructions(
    sheet,
    endColumn,
    [
      ["These leads were imported successfully and are now in the CRM.", true],
      ["Check them against your workbook: Source sheet and Source row show where each lead came from. Result says whether a new lead was created or an existing lead (same primary phone) was updated."],
      ["Sections imported: Personal details, and the number of Phones, Emails, Company details and Emergency contacts saved for each lead."],
      ["This sheet is for reference only. It is not read again if you re-import this workbook."],
      ...(sourceFileName ? [[`Imported from: ${sourceFileName}`, true]] : []),
    ],
    sourceFileName ? 92 : 78,
  );
  sheet.getRow(3).height = 6;
  const headerRow = sheet.addRow(IMPORTED_HEADERS);
  styleReportHeaderRow(headerRow);
  sheet.columns = [
    { width: 12 },
    { width: 10 },
    { width: 30 },
    { width: 20 },
    { width: 30 },
    { width: 26 },
    { width: 18 },
    { width: 12 },
    { width: 9 },
    { width: 9 },
    { width: 11 },
    { width: 12 },
    { width: 16 },
    { width: 10 },
    { width: 50 },
  ];
  sheet.getColumn(4).numFmt = "@";
  const count = (row, value) => (row.partial ? "" : value ?? 0);
  [...imported]
    .sort(
      (a, b) =>
        String(a.sourceSheet || "").localeCompare(String(b.sourceSheet || "")) ||
        (Number(a.sourceRow) || 0) - (Number(b.sourceRow) || 0),
    )
    .forEach((row) => {
      sheet.addRow([
        row.result || "",
        row.leadId != null && row.leadId !== "" && !Number.isNaN(Number(row.leadId))
          ? Number(row.leadId)
          : row.leadId ?? "",
        row.name || "",
        row.phone || "",
        row.email || "",
        row.address || row.city || "",
        row.homeBranch || "",
        row.partial ? "" : "Yes",
        count(row, row.phones),
        count(row, row.emails),
        count(row, row.companies),
        count(row, row.emergencyContacts),
        row.sourceSheet || "",
        row.sourceRow ?? "",
        row.note || "",
      ]);
    });
  styleReportBody(sheet, 5, IMPORTED_HEADERS.length);
  for (let rowNumber = 5; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const resultCell = sheet.getCell(rowNumber, 1);
    if (resultCell.value === "Created") {
      styleTagCell(resultCell, PALETTE.successFill, PALETTE.successFont);
    } else if (resultCell.value === "Updated") {
      styleTagCell(resultCell, REPORT.updatedFill, REPORT.updatedFont);
    }
    IMPORTED_SECTION_COLUMNS.forEach((column) => {
      sheet.getCell(rowNumber, column).alignment = { horizontal: "center", vertical: "top" };
    });
    const noteCell = sheet.getCell(rowNumber, IMPORTED_HEADERS.length);
    if (noteCell.value) noteCell.font = { italic: true, color: { argb: PALETTE.errorFont } };
  }
  sheet.autoFilter = `A4:${endColumn}${Math.max(4, sheet.rowCount)}`;
}

export async function buildPhoneBookFailureWorkbook(
  failures,
  {
    createdCount = 0,
    updatedCount = 0,
    lookupData = {},
    imported = [],
    sourceFileName = "",
  } = {},
) {
  const workbook = new ExcelJS.Workbook();
  const inputErrorCount = failures.filter(
    (failure) => failure.type === "error",
  ).length;
  const duplicateCount = failures.filter(
    (failure) => failure.type === "duplicate",
  ).length;
  const summarySheet = workbook.addWorksheet("Import summary", {
    properties: { tabColor: { argb: REPORT.tabSummary } },
  });
  const summaryEndColumn = columnName(7);
  summarySheet.mergeCells(`A1:${summaryEndColumn}1`);
  summarySheet.getCell("A1").value = "Phone Book Import Report";
  styleTitleCell(summarySheet.getCell("A1"), 18, REPORT.titleFill, REPORT.titleFont);
  summarySheet.getRow(1).height = 36;
  // Counts line: each number in its own colour
  summarySheet.mergeCells(`A2:${summaryEndColumn}2`);
  const countParts = [
    ["Created", createdCount, PALETTE.successFont],
    ["Updated", updatedCount, REPORT.updatedFont],
    ["Input errors", inputErrorCount, PALETTE.errorFont],
    ["Duplicates", duplicateCount, PALETTE.duplicateFont],
  ];
  summarySheet.getCell("A2").value = {
    richText: [
      ...countParts.flatMap(([label, count, color], index) => [
        {
          text: `${index ? "     |     " : ""}${label}: `,
          font: { bold: true, size: 12, color: { argb: PALETTE.headerFont } },
        },
        { text: String(count), font: { bold: true, size: 12, color: { argb: color } } },
      ]),
      ...(imported.length
        ? [{
            text: `     |     Imported rows are listed on the ${IMPORTED_SHEET_NAME} sheet`,
            font: { italic: true, size: 11, color: { argb: PALETTE.subtitleFont } },
          }]
        : []),
    ],
  };
  summarySheet.getCell("A2").fill = solidFill(REPORT.band);
  summarySheet.getCell("A2").alignment = { vertical: "middle" };
  summarySheet.getRow(2).height = 26;
  summarySheet.mergeCells(`A3:${summaryEndColumn}3`);
  summarySheet.getCell("A3").value =
    `Generated on ${reportTimestamp()}` +
    (sourceFileName ? `     •     Imported from: ${sourceFileName}` : "");
  summarySheet.getCell("A3").font = { italic: true, color: { argb: PALETTE.subtitleFont } };

  // Row 4: what was imported, section by section
  const totals = importedSectionTotals(imported);
  summarySheet.mergeCells(`A4:${summaryEndColumn}4`);
  summarySheet.getCell("A4").value = totals.leads
    ? {
        richText: [
          { text: "Sections imported:  ", font: { bold: true, color: { argb: PALETTE.successFont } } },
          {
            text:
              `Personal details: ${totals.leads} lead${totals.leads === 1 ? "" : "s"}   |   ` +
              `Phones: ${totals.phones}   |   Emails: ${totals.emails}   |   ` +
              `Company details: ${totals.companies}   |   Emergency contacts: ${totals.emergencyContacts}`,
            font: { color: { argb: PALETTE.headerFont } },
          },
        ],
      }
    : "Sections imported: none — no lead was saved from this workbook.";
  summarySheet.getCell("A4").fill = solidFill(PALETTE.successFill);
  summarySheet.getCell("A4").alignment = { vertical: "middle" };
  summarySheet.getRow(4).height = 22;

  // Row 5: how to use this report
  const sheetGuide = [
    ["How to use this report", true],
    ["•  Import summary (this sheet): totals, and one line for every row that needs attention."],
  ];
  if (imported.length)
    sheetGuide.push([`•  ${IMPORTED_SHEET_NAME}: leads saved to the CRM, with the sections imported for each. Check them against your workbook.`]);
  if (inputErrorCount)
    sheetGuide.push(["•  Input errors: rows NOT imported. Every problem of a row is listed together in its Reason column."]);
  if (duplicateCount)
    sheetGuide.push(["•  Duplicates: rows skipped because a lead with the same primary country code and phone number is already in the CRM."]);
  if (failures.length) {
    sheetGuide.push([
      "•  Click a number in the Source row column below to jump to that row on the Input errors or Duplicates sheet.",
    ]);
    sheetGuide.push([
      "Once you fix the rows on the Input errors and Duplicates sheets, save this workbook and import it again. " +
        "The system will try to create leads from those two sheets only; this sheet and the " +
        `${IMPORTED_SHEET_NAME} sheet are ignored, so nothing is imported twice.`,
      true,
    ]);
  } else {
    sheetGuide.push(["Nothing to fix: every row of the workbook was imported.", true]);
  }
  summarySheet.mergeCells(`A5:${summaryEndColumn}5`);
  const guideCell = summarySheet.getCell("A5");
  guideCell.value = {
    richText: sheetGuide.map(([text, bold], index) => ({
      text: `${index ? "\n" : ""}${text}`,
      font: {
        bold: Boolean(bold),
        size: index ? 10 : 11,
        color: { argb: index ? PALETTE.headerFont : REPORT.titleFill },
      },
    })),
  };
  guideCell.alignment = { vertical: "top", wrapText: true };
  guideCell.fill = solidFill(REPORT.band);
  guideCell.border = thinBorder();
  summarySheet.getRow(5).height = 18 * sheetGuide.length + 14;
  summarySheet.getRow(6).height = 8;

  const summaryHeaders = [
    "Issue type",
    "Contact name",
    "Primary phone",
    "Source sheet",
    "Source row (click to open)",
    "Import status",
    "What needs attention",
  ];
  const summaryHeaderRow = summarySheet.addRow(summaryHeaders);
  styleReportHeaderRow(summaryHeaderRow);
  const valueFor = (failure, header) => {
    const key = Object.keys(failure.values || {}).find(
      (candidate) => normalize(candidate) === normalize(header),
    );
    return key ? String(failure.values[key] ?? "").trim() : "";
  };
  // Report sheet rows start at 5, in the same order as the failures of each type
  const nextReportRow = { error: 5, duplicate: 5 };
  const summaryLinkCells = [];
  const reportSheetName = { error: "Input errors", duplicate: "Duplicates" };
  failures.forEach((failure) => {
    const failureType = failure.type === "duplicate" ? "duplicate" : "error";
    const reportRow = nextReportRow[failureType];
    nextReportRow[failureType] += 1;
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
    const summaryRow = summarySheet.addRow([
      failure.type === "duplicate" ? "Duplicate phone" : "Input error",
      name,
      [countryCode, primaryPhone].filter(Boolean).join(" "),
      failure.sourceSheet || "",
      failure.sourceRow ?? "",
      failure.result || "Failed",
      failure.message || "",
    ]);
    // Source row: clickable, opens the row on the Input errors / Duplicates sheet
    const linkCell = summaryRow.getCell(5);
    linkCell.value = {
      text: String(failure.sourceRow ?? reportRow),
      hyperlink: `#'${reportSheetName[failureType]}'!A${reportRow}`,
      tooltip: `Open this row on the ${reportSheetName[failureType]} sheet`,
    };
    summaryLinkCells.push(linkCell);
  });
  if (!failures.length) {
    const okRow = summarySheet.addRow([
      "No issues",
      "",
      "",
      "",
      "",
      "Imported",
      `Every workbook row was imported. Cross-check them on the ${IMPORTED_SHEET_NAME} sheet.`,
    ]);
    okRow.height = 22;
  }
  // table: header on row 7, data from row 8
  styleReportBody(summarySheet, 8, 7);
  const issueStyles = {
    "Input error": [PALETTE.errorFill, PALETTE.errorFont],
    "Duplicate phone": [PALETTE.duplicateFill, PALETTE.duplicateFont],
    "No issues": [PALETTE.successFill, PALETTE.successFont],
  };
  for (let rowNumber = 8; rowNumber <= summarySheet.rowCount; rowNumber += 1) {
    const issueCell = summarySheet.getCell(rowNumber, 1);
    const style = issueStyles[issueCell.value];
    if (style) styleTagCell(issueCell, ...style);
  }
  summaryLinkCells.forEach((cell) => {
    cell.font = { underline: true, bold: true, color: { argb: "FF1D5FBF" } };
    cell.alignment = { horizontal: "center", vertical: "top" };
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
  summarySheet.autoFilter = `A7:${summaryEndColumn}${Math.max(
    7,
    summarySheet.rowCount,
  )}`;

  // Import status + Reason first and frozen (with the name columns), so the reason
  // stays on screen while the user scrolls right to fix the row.
  const reportHeaders = [
    "Import status",
    "Reason",
    ...PHONEBOOK_WORKBOOK_HEADERS,
    "Source sheet",
    "Source row",
  ];
  const reportTypes = [
    { name: "Input errors", type: "error" },
    { name: "Duplicates", type: "duplicate" },
  ];
  const reportSheets = [];

  // Re-importable error / duplicate sheets: only when some rows failed
  (failures.length ? reportTypes : []).forEach(({ name, type }) => {
    const sheet = workbook.addWorksheet(name, {
      // frozen: Import status, Reason, Prefix, First, Middle, Last name
      views: [{ state: "frozen", xSplit: 6, ySplit: 4 }],
      properties: {
        tabColor: { argb: type === "duplicate" ? REPORT.tabDuplicates : REPORT.tabErrors },
      },
    });
    reportSheets.push(sheet);
    const reportEndColumn = columnName(reportHeaders.length);
    sheet.mergeCells(`A1:${reportEndColumn}1`);
    sheet.getCell("A1").value =
      type === "duplicate"
        ? "Duplicates — skipped, already in the CRM"
        : "Input errors — not imported, correct and re-import";
    styleTitleCell(
      sheet.getCell("A1"),
      14,
      type === "duplicate" ? PALETTE.duplicateFill : PALETTE.errorFill,
      type === "duplicate" ? PALETTE.duplicateFont : PALETTE.errorFont,
    );
    sheet.getRow(1).height = 28;
    addSheetInstructions(
      sheet,
      reportEndColumn,
      type === "duplicate"
        ? [
            ["These leads were already present in the CRM with the same primary country code and phone number, hence they were skipped. The existing leads were not changed.", true],
            ["To update the existing lead with these values: import this workbook again and choose Yes when asked whether to overwrite duplicates."],
            ["If it is a different person: correct the primary country code / phone here, then import this workbook again to create the lead."],
            ["Import status and Reason are the first two columns and stay on screen while you scroll; Source sheet / Source row (right-most) show where the row came from."],
          ]
        : [
            ["These rows were NOT imported because of the problems listed in the Reason column. All problems of a row are listed together.", true],
            ["Correct the values in this sheet (use the dropdowns; do not edit the Reference values sheet), save the workbook and import it again. The system will try to create these leads again."],
            ["Import status and Reason are the first two columns and stay on screen while you scroll; Source sheet / Source row (right-most) show where the row came from."],
          ],
      type === "duplicate" ? 76 : 62,
    );
    stylePhoneBookHeaders(sheet, reportHeaders);
    sheet.columns = reportHeaders.map((header) => ({
      width:
        header === "Reason"
          ? 42
          : header === "Import status"
            ? 16
            : header === "Prefix"
              ? 9
              : header === "Middle name"
                ? 13
                : header === "First name" || header === "Last name"
                  ? 16
                  : header.includes("relative name") || header === "Source sheet"
                    ? 20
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
          failure.result || (type === "duplicate" ? "Duplicate" : "Failed"),
          failure.message || "",
          ...rowValues,
          failure.sourceSheet || "",
          failure.sourceRow ?? "",
        ]);
      });
    // Status / Reason: wrapped (Reason may list several problems, one per line), tinted
    const statusColumn = reportHeaders.indexOf("Import status") + 1;
    const reasonColumn = reportHeaders.indexOf("Reason") + 1;
    for (let rowNumber = 5; rowNumber <= sheet.rowCount; rowNumber += 1) {
      [statusColumn, reasonColumn].forEach((column) => {
        const cell = sheet.getCell(rowNumber, column);
        cell.alignment = { vertical: "top", wrapText: true };
        cell.fill = solidFill(type === "duplicate" ? PALETTE.duplicateFill : PALETTE.errorFill);
        cell.font = { color: { argb: type === "duplicate" ? PALETTE.duplicateFont : PALETTE.errorFont } };
        cell.border = thinBorder();
      });
    }
  });

  if (imported.length) addImportedSheet(workbook, imported, sourceFileName);

  if (!failures.length) return workbook.xlsx.writeBuffer();
  await addPhoneBookReferenceSheet(workbook, lookupData);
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
