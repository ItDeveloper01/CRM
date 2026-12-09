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
  expect(sheet.getRow(4).values.slice(1)).toEqual(PHONEBOOK_WORKBOOK_HEADERS);
  expect(sheet.views[0]).toMatchObject({ xSplit: 4, ySplit: 4 });
  expect(workbook.definedNames.getRanges("PhonebookCountryCodes").ranges).not.toHaveLength(0);
  const referenceSheet = workbook.getWorksheet("Reference values");
  expect(referenceSheet.state).toBe("visible");
  expect(referenceSheet.getCell("C3").value).toBe("Pune");
  expect(referenceSheet.getCell("D3").value).toBe("Holiday Maker");
  expect(referenceSheet.getCell("E3").value).toBe("India");
  expect(referenceSheet.getCell("F3").value).toBe("+91");
  expect(referenceSheet.getCell("G3").value).toBe("Spouse");
  expect(referenceSheet.getCell("H3").value).toBe("Pune");
  expect(referenceSheet.getCell("I3").value).toBe("Kothrud");
  expect(referenceSheet.getCell("M3").value).toBe("Private Limited");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Source");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Customer ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Home branch ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Customer type ID");
  expect(PHONEBOOK_WORKBOOK_HEADERS).not.toContain("Marital Status ID");
  const categoryColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Category");
  expect(PHONEBOOK_WORKBOOK_HEADERS.slice(categoryColumn, categoryColumn + 9)).toEqual([
    "Category",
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
    categoryColumn + 9,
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
  // Subtle header style: soft fill, dark text
  expect(sheet.getCell(4, 1).fill.fgColor.argb).toBe("FFEEF2F6");
  expect(sheet.getCell(4, 1).font.color.argb).toBe("FF2E3F50");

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
  expect(referenceSheet.getCell("M3").value).toBe("Recently Added Company Type");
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
    ...PHONEBOOK_WORKBOOK_HEADERS,
    "Import status",
    "Reason",
    "Source sheet",
    "Source row",
  ];
  const inputErrorsSheet = workbook.getWorksheet("Input errors");
  const duplicatesSheet = workbook.getWorksheet("Duplicates");
  const referenceSheet = workbook.getWorksheet("Reference values");
  expect(workbook.worksheets[0].name).toBe("Import summary");
  expect(referenceSheet.getCell("B3").value).toBe("Female");
  const genderColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Gender") + 1;
  expect(inputErrorsSheet.getCell(5, genderColumn).dataValidation.formulae).toEqual([
    "=PhonebookGenders",
  ]);
  const companyTypeColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Company type") + 1;
  expect(duplicatesSheet.getCell(5, companyTypeColumn).dataValidation.formulae).toEqual([
    "=PhonebookCompanyTypes",
  ]);
  expect(workbook.getWorksheet("Import summary").getCell("A2").value).toContain(
    "Input errors: 1",
  );
  expect(inputErrorsSheet.getRow(4).values.slice(1)).toEqual(reportHeaders);
  expect(duplicatesSheet.getRow(4).values.slice(1)).toEqual(reportHeaders);
  expect(
    inputErrorsSheet.getCell(5, PHONEBOOK_WORKBOOK_HEADERS.indexOf("First name") + 1)
      .value,
  ).toBe("");
  expect(
    inputErrorsSheet.getCell(5, PHONEBOOK_WORKBOOK_HEADERS.length + 2).value,
  ).toBe("First name is required.");
  expect(
    duplicatesSheet.getCell(5, PHONEBOOK_WORKBOOK_HEADERS.length + 4).value,
  ).toBe(9);

  // Codes/phones are text in the report too, so a picked "+91" stays "+91"
  const primaryCodeColumn = PHONEBOOK_WORKBOOK_HEADERS.indexOf("Primary country code") + 1;
  expect(inputErrorsSheet.getColumn(primaryCodeColumn).numFmt).toBe("@");
  expect(
    inputErrorsSheet.getColumn(PHONEBOOK_WORKBOOK_HEADERS.indexOf("Emergency 1 country code") + 1).numFmt,
  ).toBe("@");
  expect(inputErrorsSheet.getCell(5, primaryCodeColumn).dataValidation.formulae).toEqual([
    "=PhonebookCountryCodes",
  ]);
  expect(
    inputErrorsSheet.getCell(5, PHONEBOOK_WORKBOOK_HEADERS.indexOf("Area") + 1)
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
