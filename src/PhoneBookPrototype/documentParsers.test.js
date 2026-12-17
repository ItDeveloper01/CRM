// PROTOTYPE tests: document reading rules.
import { isValidAadhaar, isValidPan, parseAadhaar, parsePan, parsePassportMrz, parsePassportPage, verhoeffCheckDigit } from "./documentParsers";

const field = (r, key) => r.fields.find((f) => f.key === key) || {};
const ICAO = "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10";

describe("passport MRZ", () => {
  test("reads the ICAO specimen and confirms all check digits", () => {
    const r = parsePassportMrz(`REPUBLIC OF UTOPIA\n${ICAO}`);
    expect(r.checks).toEqual({ numberOk: true, dobOk: true, expiryOk: true });
    expect(field(r, "passportNumber").value).toBe("L898902C3");
    expect(field(r, "dateOfBirth").value).toBe("12-08-1974");
    expect(field(r, "dateOfExpiry").value).toBe("15-04-2012");
    expect(field(r, "givenNames").value).toBe("ANNA MARIA");
  });

  test("fixes O/0 mix-ups in numeric positions", () => {
    const r = parsePassportMrz("P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36 UTO74O8122F12O4159ZE184226B<<<<<10");
    expect(r.checks).toEqual({ numberOk: true, dobOk: true, expiryOk: true });
  });

  test("catches a wrong passport number digit", () => {
    const r = parsePassportMrz("P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C46UTO7408122F1204159ZE184226B<<<<<10");
    expect(r.checks.numberOk).toBe(false);
  });

  test("flags noisy names (filler read as K/L) but keeps real K names", () => {
    const noisy = parsePassportMrz("P<UTOERIKSSON<<ANNA<KMARIA<K<K<<KKLLLLLLLLLL\nL898902C36UT07408122F1204159ZE184226B<<<<<10");
    expect(field(noisy, "givenNames").confident).toBe(false);
    const clean = parsePassportMrz("P<INDPRAJAPATI<<KIRAN<KUMAR<<<<<<<<<<<<<<<<<<<\nL898902C36IND7408122M1204159ZE184226B<<<<<10");
    expect(field(clean, "givenNames")).toMatchObject({ value: "KIRAN KUMAR", confident: true });
  });
});

describe("Aadhaar", () => {
  const valid = "23412341234" + verhoeffCheckDigit("23412341234");
  const spaced = valid.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3");

  test("check digit accepts valid and rejects typos and leading 0/1", () => {
    expect(isValidAadhaar(valid)).toBe(true);
    expect(isValidAadhaar(spaced)).toBe(true);
    expect(isValidAadhaar(valid.slice(0, 11) + ((Number(valid[11]) + 1) % 10))).toBe(false);
    expect(isValidAadhaar("1" + valid.slice(1))).toBe(false);
  });

  test("reads number, name, DOB and gender, ignoring the 16-digit VID", () => {
    const r = parseAadhaar(`Government of India\nAarav Daksh Prajapati\nDOB: 05/08/2018\nMALE\n${spaced}\nVID : 9134 5678 9012 3456`);
    expect(field(r, "aadhaarNumber")).toMatchObject({ value: spaced, confident: true });
    expect([field(r, "name").value, field(r, "dateOfBirth").value, field(r, "gender").value]).toEqual(["Aarav Daksh Prajapati", "05-08-2018", "Male"]);
  });
});

describe("PAN", () => {
  test("reads number, name, father's name and DOB", () => {
    const r = parsePan("INCOME TAX DEPARTMENT\nPermanent Account Number Card\nABCPE1234F\nName\nDAKSH PRAJAPATI\nFather's Name\nRAMESH PRAJAPATI\nDate of Birth\n12/03/1990");
    expect([field(r, "panNumber").value, field(r, "name").value, field(r, "fatherName").value, field(r, "dateOfBirth").value]).toEqual(["ABCPE1234F", "DAKSH PRAJAPATI", "RAMESH PRAJAPATI", "12-03-1990"]);
  });

  test("fixes OCR letter/digit mix-ups and validates the format", () => {
    expect(field(parsePan("ABCPEI2S4F"), "panNumber").value).toBe("ABCPE1254F");
    expect(isValidPan("ABCPE1234F")).toBe(true);
    expect(isValidPan("ABCDE1234F")).toBe(false); // 4th letter D is not a valid holder type
  });
});

describe("passport printed page (place and date of issue)", () => {
  const mrz = parsePassportMrz("P<INDPRAJAPATI<<DAKSH<<<<<<<<<<<<<<<<<<<<<<<<<\nZ1234567<1IND9007219M3102145<<<<<<<<<<<<<<08").fields;

  test("reads both from label lines and confirms the 10-year validity", () => {
    const page = "Passport No. Nationality\nZ1234567 IND\nGiven names Date of issue\nDAKSH 15/02/2021\nDate of birth Date of expiry\n21/07/1990 14/02/2031\nPlace of issue\nPUNE";
    const f = parsePassportPage(page, mrz);
    expect(field({ fields: f }, "placeOfIssue")).toMatchObject({ value: "PUNE", confident: false });
    expect(field({ fields: f }, "dateOfIssue")).toMatchObject({ value: "15-02-2021", confident: true });
  });

  test("finds the issue date without a label, and leaves place empty when not printed", () => {
    const f = parsePassportPage("21/07/1990\n15/02/2021\n14/02/2031", mrz);
    expect(field({ fields: f }, "dateOfIssue").value).toBe("15-02-2021");
    expect(field({ fields: f }, "placeOfIssue").value).toBe("");
  });

  test("an issue date that does not fit the validity rule stays amber", () => {
    const f = parsePassportPage("Date of issue 16/02/2021", mrz);
    expect(field({ fields: f }, "dateOfIssue")).toMatchObject({ value: "16-02-2021", confident: false });
  });
});

describe("passport page: real OCR output of the specimen images", () => {
  const ocr = "SPECIMEN - SAMPLE FOR TESTING - NOT A REAL DOCUMENT\nPASSPORT - data page (sample)\nPassport No. Nationality\nZ1234567 IND\nSurname Sex\nPRAJAPATI M\nGiven names Date of issue\nDAKSH 15/02/2021\nDate of birth Date of expiry\n21/07/1990 14/02/2031\nPlace of issue\nP<INDPRAJAPATI<K<KDAKSH<KLLLLLLLLLLLLLLLLLLLLLL\nZ1234567<1IND9007219M3102145<<K<K<Kk08\n";
  const mrz = parsePassportMrz(ocr).fields;

  test("full page: date found; the strip below the label is not taken as the place", () => {
    const f = { fields: parsePassportPage(ocr, mrz) };
    expect(field(f, "dateOfIssue")).toMatchObject({ value: "15-02-2021", confident: true });
    expect(field(f, "placeOfIssue").value).toBe("");
  });

  test("upper-page pass (column mode) gives the place", () => {
    const upper = "Passport No. Nationality\nZ1234567 IND\nGiven names Date of issue\nDAKSH 15/02/2021\nPlace of issue\nPUNE\n";
    expect(field({ fields: parsePassportPage(upper, mrz) }, "placeOfIssue").value).toBe("PUNE");
  });
});

describe("Aadhaar back side: address", () => {
  const { parseAadhaarBack } = require("./documentParsers");

  test("reads the address from the label to the PIN code, skipping helpline lines", () => {
    const r = parseAadhaarBack("Unique Identification Authority of India\nAddress:\nS/O Ramesh Prajapati, Flat 12,\nSample Society, Kothrud,\nPune, Maharashtra - 411038\n2341 2341 2346\n1947 help@uidai.gov.in www.uidai.gov.in");
    expect(r.ok).toBe(true);
    expect(r.fields[0].value).toBe("S/O Ramesh Prajapati, Flat 12, Sample Society, Kothrud, Pune, Maharashtra - 411038");
    expect(r.pin).toBe("411038");
  });

  test("finds the address by the PIN code when there is no label", () => {
    const r = parseAadhaarBack("Flat 12, Sample Society\nKothrud, Pune\nMaharashtra 411 038\n2341 2341 2346");
    expect(r.fields[0].value).toBe("Flat 12, Sample Society, Kothrud, Pune, Maharashtra 411 038");
  });

  test("says so when there is no address", () => {
    expect(parseAadhaarBack("2341 2341 2346").ok).toBe(false);
  });
});

describe("driving licence, voter ID, masked Aadhaar", () => {
  const p = require("./documentParsers");
  test("driving licence number and dates", () => {
    const r = p.parseDrivingLicence("UNION OF INDIA\nDriving Licence\nDL No. MH12 20110012345\nName: DAKSH PRAJAPATI\nDOB: 21-07-1990\nDate of Issue: 10-08-2011\nValid Till: 20-07-2030");
    const v = Object.fromEntries(r.fields.map((f) => [f.key, f.value]));
    expect(v.number).toBe("MH12 20110012345");
    expect(v.dateOfBirth).toBe("21-07-1990");
    expect(v.dateOfExpiry).toBe("20-07-2030");
    expect(p.isValidDrivingLicence("MH12 20110012345")).toBe(true);
  });
  test("voter ID EPIC number, with O read for 0", () => {
    const r = p.parseVoterId("ELECTION COMMISSION OF INDIA\nABC12345O7\nElector's Name: Daksh Prajapati\nFather's Name: Ramesh Prajapati\nSex: Male");
    expect(r.fields[0].value).toBe("ABC1234507");
    expect(r.fields.find((f) => f.key === "relativeName").value).toBe("Ramesh Prajapati");
  });
  test("masked Aadhaar is read as masked", () => {
    const r = p.parseAadhaar("Government of India\nDaksh Prajapati\nDOB: 21/07/1990\nMALE\nXXXX XXXX 2346");
    expect(r.masked).toBe(true);
    expect(r.fields[0].value).toBe("XXXX XXXX 2346");
    expect(p.isMaskedAadhaar("xxxx xxxx 2346")).toBe(true);
  });
});

test("passport names come from the printed rows when the strip's << is misread", () => {
  const p = require("./documentParsers");
  // Real OCR output of the Priya specimen: the strip reads "<KK" between surname and given name
  const text = "PASSPORT - data page (sample)\n\nPassport No. Nationality\nIND\n\nY2345678\n\nSurname Sex\nPRAJAPATI F\n\nGiven names Date of issue\nPRIYA 11/10/2020\n\nDate of birth Date of expiry\n\n12/03/1992 10/10/2030\nPlace of issue\nMUMBAI\n\nP<INDPRAJAPATI<KKPRIYA<LLLLLLLLLLLLLLLLLLLLLKLKL\n\nY2345678<9IND9203125F3010105<<K<K<KK08\n";
  const mrz = p.parsePassportMrz(text);
  const page = p.parsePassportPage(text, mrz.fields, mrz.mrz[0]);
  const v = Object.fromEntries(page.map((f) => [f.key, f]));
  expect(v.surname).toMatchObject({ value: "PRAJAPATI", confident: true });
  expect(v.givenNames).toMatchObject({ value: "PRIYA", confident: true });
  expect(v.placeOfIssue.value).toBe("MUMBAI");
});
