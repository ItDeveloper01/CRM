import ExcelJS from "exceljs";
import {
  buildPhoneBookWorkbook,
  buildPhoneBookFailureWorkbook,
  createPhoneBookLookups,
  mapPhoneBookWorkbookValues,
  parsePhoneBookWorkbook,
  PHONEBOOK_WORKBOOK_HEADERS,
} from "./phoneBookWorkbook";

const lookups = {
  countries: [{ id: 91, countryName: "India", mobileCode: "+91" }],
  branches: [{ id: 7, branch: "Pune" }],
  customerTypes: [{ id: 4, customerType: "Holiday Maker" }],
  companyTypes: [{ id: 2, companyTypeName: "Private Limited" }],
  relationships: [{ code: "SPOUSE", name: "Spouse" }],
  cityAreas: { Pune: ["Kothrud", "Baner"] },
};

const validValues = {
  Prefix: "Ms.",
  "First name": "Anita",
  "Middle name": "",
  "Last name": "Patil",
  Gender: "Female",
  "Date of birth": "1990-01-02",
  "Home branch": "Pune",
  "Customer type": "Holiday Maker",
  "Company name": "Patil Travels",
  "Legal / registered company name": "Patil Travels Private Limited",
  "GST number": "27ABCDE1234F1Z5",
  "PAN number": "ABCDE1234F",
  "Company type": "Private Limited",
  "Company email": "accounts@example.com",
  "Company phone": "9876543212",
  Website: "https://example.com",
  "Primary country code": "+91",
  "Primary phone": "9876543210",
  "Primary WhatsApp": "No",
  "Primary email": "anita@example.com",
  "Emergency 1 country code": "+91",
  "Emergency 1 phone": "9876543211",
  "Emergency 1 relative name": "Ravi Patil",
  "Emergency 1 relationship": "Spouse",
};

// Header cells may hold a second line of notes ("(Mandatory)", "Select from list")
const headerTexts = (sheet) =>
  sheet.getRow(4).values.slice(1).map((value) =>
    String(value?.richText ? value.richText.map((part) => part.text).join("") : value).split("\n")[0],
  );

test("workbook provides titled headers, lookup dropdowns, and parses all rows", async () => {
  const buffer = await buildPhoneBookWorkbook(
    [validValues],
    createPhoneBookLookups(lookups),
  );
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheet = workbook.getWorksheet("Phonebook");
  expect(sheet.getCell("A1").value).toContain("Phonebook contacts");
  expect(sheet.getRow(3).getCell(1).value).toBe("Personal Details");
  expect(headerTexts(sheet)).toEqual(PHONEBOOK_WORKBOOK_HEADERS);
  expect(sheet.views[0]).toMatchObject({ xSplit: 4, ySplit: 4 });
  // mandatory + dropdown notes, no filter arrows, typed country codes allowed
  const genderHeader = sheet.getCell(4, PHONEBOOK_WORKBOOK_HEADERS.indexOf("Gender") + 1);
  expect(genderHeader.text).toContain("(Mandatory)");
  expect(genderHeader.text).toContain("Select from list");
  expect(genderHeader.fill.fgColor.argb).toBe("FFDCEBF7");
  expect(sheet.getCell(4, PHONEBOOK_WORKBOOK_HEADERS.indexOf("Middle name") + 1).value).toBe("Middle name");
  expect(sheet.autoFilter).toBeFalsy();
  const codeValidation = sheet.getCell(5, PHONEBOOK_WORKBOOK_HEADERS.indexOf("Primary country code") + 1).dataValidation;
  expect(codeValidation.showErrorMessage).toBeFalsy();
  expect(sheet.getCell("A2").text).toContain("Do NOT edit, rename or delete the Reference values sheet");
  expect(workbook.definedNames.getRanges("PhonebookCountryCodes").ranges).not.toHaveLength(0);
  const referenceSheet = workbook.getWorksheet("Reference values");
  expect(referenceSheet.state).toBe("visible");
  expect(referenceSheet.sheetProtection).toBeTruthy();
  expect(referenceSheet.getCell("A1").value).toContain("DO NOT edit");
  expect(referenceSheet.getCell("C3").value).toBe("Pune");
  expect(referenceSheet.getCell("D3").value).toBe("Holiday Maker");
  expect(referenceSheet.getCell("E3").value).toBe("India");
  expect(referenceSheet.getCell("F3").value).toBe("+91");
  expect(referenceSheet.getCell("G3").value).toBe("Spouse");
  expect(referenceSheet.getCell("H3").value).toBe("Pune");
  expect(referenceSheet.getCell("I3").value).toBe("Kothrud");
  expect(referenceSheet.getCell("L3").value).toBe("Private Limited");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Source");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Customer ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Home branch ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Customer type ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Marital Status ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Category");
  const maritalColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Marital status");
  expect(PHONEBOOK_WORKBOOK_HEADERS.slice(maritalColumn, maritalColumn + 9)).toEqual([
    "Marital status",
    "Company name",
    "Legal / registered company name",
    "GST number",
    "PAN number",
    "Company type",
    "Company email",
    "Company phone",
    "Website",
  ]);
  expect(PHONEBOOK_WORKBOOK_HEADERS.indexOf("Primary country code")).toBe(
    maritalColumn + 9,
  );

  const countryColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Primary country code") + 1;
  expect(sheet.getCell(5, countryColumn).dataValidation).toMatchObject({
    type: "list",
    allowBlank: true,
    formulae: ["=PhonebookCountryCodes"],
  });
  const branchColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Home branch") + 1;
  expect(sheet.getCell(5, branchColumn).dataValidation.formulae).toEqual([
    "=PhonebookBranches",
  ]);
  expect(
    workbook.definedNames.getRanges("PhonebookBranches").ranges,
  ).toContain("'Reference values'!$C$3");
  const companyTypeColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Company type") + 1;
  expect(sheet.getCell(5, companyTypeColumn).dataValidation.formulae).toEqual([
    "=PhonebookCompanyTypes",
  ]);
  const customerSinceColumn =
    PHONEBOOK_WORKBOOK_HEADERS.indexOf("Customer since") + 1;
  expect(sheet.getColumn(customerSinceColumn).numFmt).toBe("yyyy-mm-dd");
  expect(sheet.getCell(
    5,
    PHONEBOOK_WORKBOOK_HEADERS.indexOf("City") + 1,
  ).dataValidation.formulae).toEqual(["=PhonebookCities"]);
  // Area lists only the areas of that row's City (hidden CityAreas sheet)
  const cityLetter = String.fromCharCode(64 + PHONEBOOK_WORKBOOK_HEADERS.indexOf("City") + 1);
  const areaColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Area") + 1;
  const areaFormula = sheet.getCell(5, areaColumn).dataValidation.formulae[0];
  expect(areaFormula).toContain(`MATCH($${cityLetter}5,CityAreas!$1:$1,0)`);
  expect(sheet.getCell(9, areaColumn).dataValidation.formulae[0]).toContain(`$${cityLetter}9`);
  const cityAreasSheet = workbook.getWorksheet("CityAreas");
  expect(cityAreasSheet.state).toBe("hidden");
  expect(cityAreasSheet.getCell("A1").value).toBe("Pune");
  expect(cityAreasSheet.getCell("A2").value).toBe("Kothrud");
  expect(cityAreasSheet.getCell("A3").value).toBe("Baner");
  // Subtle header style on free-text columns: soft fill, dark text
  expect(sheet.getCell(4, 3).fill.fgColor.argb).toBe("FFEEF2F6");
  expect(sheet.getCell(4, 3).font.color.argb).toBe("FF2E3F50");

  const records = await parsePhoneBookWorkbook(buffer);
  expect(records).toHaveLength(1);
  expect(records[0].values["Emergency 1 relative name"]).toBe("Ravi Patil");
});

test("parses Excel serial values in Customer since as ISO dates", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Phonebook");
  sheet.addRow([
    "Prefix",
    "First name",
    "Last name",
    "Gender",
    "Home branch",
    "Primary country code",
    "Primary phone",
    "Customer since",
  ]);
  sheet.addRow([
    "Mr.",
    "Anita",
    "Patil",
    "Female",
    "Pune",
    "+91",
    "9876543210",
    43617,
  ]);
  sheet.addRow([
    "Ms.",
    "Priya",
    "Deshmukh",
    "Female",
    "Pune",
    "+91",
    "9922334455",
    "43617",
  ]);

  const records = await parsePhoneBookWorkbook(await workbook.xlsx.writeBuffer());
  expect(records[0].values["Customer since"]).toBe("2019-06-01");
  expect(records[1].values["Customer since"]).toBe("2019-06-01");
});

test("maps the complete phone and emergency-contact row into API shapes", () => {
  const contact = mapPhoneBookWorkbookValues(validValues, lookups);
  expect(contact.homeBranchId).toBe(7);
  expect(contact.customerType).toBe(4);
  expect(contact.companyDetails).toEqual({
    companyName: "Patil Travels",
    legalName: "Patil Travels Private Limited",
    gstNumber: "27ABCDE1234F1Z5",
    panNumber: "ABCDE1234F",
    companyType: "2",
    companyEmail: "accounts@example.com",
    companyPhone: "9876543212",
    website: "https://example.com",
  });
  expect(contact.phones).toHaveLength(5);
  expect(contact.phones[0]).toMatchObject({
    type: "Primary",
    countryCode: "+91",
    number: "9876543210",
  });

  expect(contact.emergencyContacts).toEqual([
    expect.objectContaining({
      countryCode: "+91",
      phone: "9876543211",
      relativeName: "Ravi Patil",
      relationCode: "SPOUSE",
    }),
  ]);
});

test("resolves current master labels to numeric database ids", () => {
  const contact = mapPhoneBookWorkbookValues({
    ...validValues,
    "Home branch": "New branch",
    "Customer type": "New customer type",
    "Company type": "New company type",
  }, {
    ...lookups,
    branches: [{ Id: 31, BranchName: "New branch" }],
    customerTypes: [{ Id: 15, CustomerType: "New customer type" }],
    companyTypes: [{ Id: 16, CompanyTypeName: "New company type" }],
  });
  expect(contact).toMatchObject({ homeBranchId: 31, customerType: 15 });
  expect(contact.companyDetails.companyType).toBe("16");
});

test("business ownership details are optional but require a company name when used", () => {
  const blankBusinessDetails = {
    ...validValues,
    "Company name": "",
    "Legal / registered company name": "",
    "GST number": "",
    "PAN number": "",
    "Company type": "",
    "Company email": "",
    "Company phone": "",
    Website: "",
  };
  expect(
    mapPhoneBookWorkbookValues(blankBusinessDetails, lookups).companyDetails,
  ).toMatchObject({ companyName: "", companyType: "" });
  expect(() =>
    mapPhoneBookWorkbookValues(
      { ...validValues, "Company name": "" },
      lookups,
    ),
  ).toThrow("Company name is required when Business Ownership Details are provided.");
});

test("reference sheet and dropdowns use updated master values on each workbook build", async () => {
  const buffer = await buildPhoneBookWorkbook([], createPhoneBookLookups({
    countries: [{ Id: 1, CountryName: "India", MobileCode: "+91" }],
    branches: [{ Id: 42, BranchName: "Recently Added Branch" }],
    customerTypes: [{ Id: 9, CustomerType: "Recently Added Type" }],
    companyTypes: [{ Id: 11, CompanyTypeName: "Recently Added Company Type" }],
    relationships: [{ Code: "NEW", Name: "Recently Added Relation" }],
    cityAreas: { "Recently Added City": ["Recently Added Area"] },
  }));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const referenceSheet = workbook.getWorksheet("Reference values");
  expect(referenceSheet.getCell("C3").value).toBe("Recently Added Branch");
  expect(referenceSheet.getCell("D3").value).toBe("Recently Added Type");
  expect(referenceSheet.getCell("G3").value).toBe("Recently Added Relation");
  expect(referenceSheet.getCell("H3").value).toBe("Recently Added City");
  expect(referenceSheet.getCell("I3").value).toBe("Recently Added Area");
  expect(referenceSheet.getCell("L3").value).toBe("Recently Added Company Type");
  expect(workbook.definedNames.getRanges("PhonebookBranches").ranges).toContain(
    "'Reference values'!$C$3",
  );
});

test.each([
  [{ ...validValues, "Secondary country code": "+91" }, "Secondary phone"],
  [{ ...validValues, "Secondary phone": "9876543210" }, "Select a country code"],
  [{ ...validValues, "Primary phone": "" }, "Enter the phone number"],
])("rejects incomplete phone pairs before an API call", (values, message) => {
  expect(() => mapPhoneBookWorkbookValues(values, lookups)).toThrow(message);
});

test("template starts with a How to fill sheet listing every section and field", async () => {
  const buffer = await buildPhoneBookWorkbook([], createPhoneBookLookups(lookups));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  expect(workbook.worksheets[0].name).toBe("How to fill");
  expect(workbook.worksheets[1].name).toBe("Phonebook");
  const guide = workbook.getWorksheet("How to fill");
  const rows = [];
  guide.eachRow((row) => rows.push(row.values.slice(1).map((value) => (value == null ? "" : String(value)))));
  const flat = rows.map((row) => row.join(" | "));
  ["Personal Details", "Business Ownership Details", "Phone and Emails", "Emergency Contacts"].forEach(
    (section) => expect(flat.some((line) => line.startsWith(`${section}  —`))).toBe(true),
  );
  const primaryCode = rows.find((row) => row[2] === "Primary country code");
  expect(primaryCode[3]).toBe("Yes");
  expect(primaryCode[4]).toBe("Type the digits or select");
  const firstName = rows.find((row) => row[2] === "First name");
  expect(firstName.slice(1, 5)).toEqual(["B", "First name", "Yes", "Type text"]);
  expect(rows.find((row) => row[2] === "Middle name")[3]).toBe("No");
  expect(rows.find((row) => row[2] === "Emergency 1 / 2 / 3 relationship")[4]).toBe("Select from list");
  // the guide is never read as contact data
  const records = await parsePhoneBookWorkbook(buffer);
  expect(records).toHaveLength(0);
});

test("a typed country code without + is accepted", () => {
  const contact = mapPhoneBookWorkbookValues(
    { ...validValues, "Primary country code": "91" },
    lookups,
  );
  expect(contact.phones[0].countryCode).toBe("+91");
});

test("+91 is first in the country code list", () => {
  const result = createPhoneBookLookups({
    countries: [
      { countryName: "Afghanistan", mobileCode: "+93" },
      { countryName: "India", mobileCode: "+91" },
    ],
  });
  expect(result.countryCodes).toEqual(["+91", "+93"]);
  expect(result.countries).toEqual(["India", "Afghanistan"]);
});

test("lists every problem of a row together, numbered", () => {
  let error;
  try {
    mapPhoneBookWorkbookValues(
      {
        ...validValues,
        "First name": "",
        "Primary email": "not-an-email",
        "Emergency 2 relative name": "Partly filled",
      },
      lookups,
    );
  } catch (caught) {
    error = caught;
  }
  expect(error.messages).toEqual([
    "First name is required.",
    "Enter a valid primary email address.",
    "Emergency contact 2: country code and phone are required.",
    "Emergency contact 2: choose a valid relationship from the workbook dropdown.",
  ]);
  expect(error.message).toBe(
    "1. First name is required.\n2. Enter a valid primary email address.\n" +
      "3. Emergency contact 2: country code and phone are required.\n" +
      "4. Emergency contact 2: choose a valid relationship from the workbook dropdown.",
  );
});

test("drops blank emergency slots and rejects partly filled slots", () => {
  const contact = mapPhoneBookWorkbookValues(validValues, lookups);
  expect(contact.emergencyContacts).toHaveLength(1);
  expect(() =>
    mapPhoneBookWorkbookValues({
      ...validValues,
      "Emergency 2 relative name": "Partly filled",
    }, lookups),
  ).toThrow("Emergency contact 2: country code and phone are required.");
});

test("success-only report lists imported rows and skips the error sheets", async () => {
  const buffer = await buildPhoneBookFailureWorkbook([], {
    createdCount: 1,
    updatedCount: 1,
    imported: [
      { result: "Updated", leadId: "12", name: "Shah, Asha", phone: "+91 9000000002", phones: 1, emails: 0, companies: 0, emergencyContacts: 0, sourceSheet: "Phonebook", sourceRow: 6 },
      { result: "Created", leadId: "45", name: "Kulkarni, Rahul", phone: "+91 9876543210", email: "rahul@example.com", city: "Pune", homeBranch: "Pune", phones: 2, emails: 1, companies: 1, emergencyContacts: 2, sourceSheet: "Phonebook", sourceRow: 5 },
    ],
  });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Import summary", "Imported Successfully"]);
  const summarySheet = workbook.getWorksheet("Import summary");
  expect(summarySheet.getCell("A8").value).toBe("No issues");
  expect(summarySheet.getCell("A4").text).toContain(
    "Personal details: 2 leads   |   Phones: 3   |   Emails: 1   |   Company details: 1   |   Emergency contacts: 2",
  );
  expect(summarySheet.getCell("A5").text).toContain("Nothing to fix");
  const imported = workbook.getWorksheet("Imported Successfully");
  expect(imported.getCell("A2").text).toContain("imported successfully");
  expect(imported.getRow(4).values.slice(1)).toEqual([
    "Result", "Lead ID", "Contact name", "Primary phone", "Primary email",
    "Address (Area, City)", "Home branch", "Personal details", "Phones", "Emails",
    "Company details", "Emergency contacts", "Source sheet", "Source row", "Note",
  ]);
  // sorted by source row
  expect(imported.getCell("A5").value).toBe("Created");
  expect(imported.getCell("B5").value).toBe(45);
  expect(imported.getCell("D5").value).toBe("+91 9876543210");
  expect(imported.getRow(5).values.slice(8, 13)).toEqual(["Yes", 2, 1, 1, 2]);
  expect(imported.getCell("N6").value).toBe(6);
});

test("rejects non-phone characters and creates a row-level failure report", async () => {
  expect(() =>
    mapPhoneBookWorkbookValues({
      ...validValues,
      "Primary phone": "98765CALL10",
    }, lookups),
  ).toThrow("use digits, spaces, dashes, or brackets only");

  const buffer = await buildPhoneBookFailureWorkbook(
    [
      {
        type: "error",
        sourceRow: 8,
        sourceSheet: "Phonebook",
        values: { ...validValues, "First name": "" },
        result: "Failed",
        message: "First name is required.",
      },
      {
        type: "duplicate",
        sourceRow: 9,
        sourceSheet: "Phonebook",
        values: validValues,
        result: "Skipped — duplicate primary phone",
        message: "Primary phone already belongs to Rahul Kulkarni.",
      },
    ],
    { lookupData: createPhoneBookLookups(lookups) },
  );
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const reportHeaders = [
    "Import status",
    "Reason",
    ...PHONEBOOK_WORKBOOK_HEADERS,
    "Source sheet",
    "Source row",
  ];
  const col = (header) => reportHeaders.indexOf(header) + 1;
  const inputErrorsSheet = workbook.getWorksheet("Input errors");
  const duplicatesSheet = workbook.getWorksheet("Duplicates");
  const referenceSheet = workbook.getWorksheet("Reference values");
  expect(workbook.worksheets[0].name).toBe("Import summary");
  expect(referenceSheet.getCell("B3").value).toBe("Female");
  const genderColumn = col("Gender");
  expect(inputErrorsSheet.getCell(5, genderColumn).dataValidation.formulae).toEqual([
    "=PhonebookGenders",
  ]);
  const companyTypeColumn = col("Company type");
  expect(duplicatesSheet.getCell(5, companyTypeColumn).dataValidation.formulae).toEqual([
    "=PhonebookCompanyTypes",
  ]);
  const summary = workbook.getWorksheet("Import summary");
  expect(summary.getCell("A1").value).toBe("Phone Book Import Report");
  expect(summary.getCell("A1").font.bold).toBe(true);
  expect(summary.getCell("A2").text).toContain("Input errors: 1");
  expect(summary.getCell("A8").value).toBe("Input error");
  expect(summary.getRow(7).values.slice(1)[0]).toBe("Issue type");
  expect(summary.getCell("A5").text).toContain("import it again");
  expect(duplicatesSheet.getCell("A2").text).toContain("already present in the CRM");
  expect(inputErrorsSheet.properties.tabColor.argb).toBe("FFD9534F");
  // review columns first and frozen; summary Source row links to the report row
  expect(inputErrorsSheet.views[0].xSplit).toBe(6);
  expect(inputErrorsSheet.getCell(3, 1).value).toBe("Import Review");
  expect(summary.getCell("E8").value.hyperlink).toBe("#'Input errors'!A5");
  expect(summary.getCell("E9").value.hyperlink).toBe("#'Duplicates'!A5");
  expect(summary.getCell("E9").value.text).toBe("9");
  expect(headerTexts(inputErrorsSheet)).toEqual(reportHeaders);
  expect(headerTexts(duplicatesSheet)).toEqual(reportHeaders);
  expect(inputErrorsSheet.autoFilter).toBeFalsy();
  expect(
    inputErrorsSheet.getCell(5, col("First name"))
      .value,
  ).toBe("");
  expect(
    inputErrorsSheet.getCell(5, col("Reason")).value,
  ).toBe("First name is required.");
  expect(
    duplicatesSheet.getCell(5, col("Source row")).value,
  ).toBe(9);

  // Codes/phones are text in the report too, so a picked "+91" stays "+91"
  const primaryCodeColumn = col("Primary country code");
  expect(inputErrorsSheet.getColumn(primaryCodeColumn).numFmt).toBe("@");
  expect(
    inputErrorsSheet.getColumn(col("Emergency 1 country code")).numFmt,
  ).toBe("@");
  expect(inputErrorsSheet.getCell(5, primaryCodeColumn).dataValidation.formulae).toEqual([
    "=PhonebookCountryCodes",
  ]);
  expect(
    inputErrorsSheet.getCell(5, col("Area"))
      .dataValidation.formulae[0],
  ).toContain("CityAreas");

  const records = await parsePhoneBookWorkbook(buffer);
  expect(records).toHaveLength(2);
  expect(records.map((record) => record.sourceSheet)).toEqual([
    "Input errors",
    "Duplicates",
  ]);
});

test("area must belong to the selected city; blank primary email is allowed", () => {
  const withCityAreas = { ...lookups, cityAreas: { Pune: ["Kothrud", "Baner"], Mumbai: ["Dadar"] } };
  expect(
    mapPhoneBookWorkbookValues({ ...validValues, City: "Pune", Area: "Kothrud" }, withCityAreas).area,
  ).toBe("Kothrud");
  expect(() =>
    mapPhoneBookWorkbookValues({ ...validValues, City: "Pune", Area: "Dadar" }, withCityAreas),
  ).toThrow('Area "Dadar" is not in Pune');
  expect(() =>
    mapPhoneBookWorkbookValues({ ...validValues, City: "", Area: "Dadar" }, withCityAreas),
  ).toThrow("Select the City before the Area.");

  const noEmail = mapPhoneBookWorkbookValues({ ...validValues, "Primary email": "" }, withCityAreas);
  expect(noEmail.emails.find((email) => email.type === "Primary").email).toBe("");
});
