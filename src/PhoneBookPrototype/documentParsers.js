// PROTOTYPE: document reading rules (passport MRZ, Aadhaar, PAN). Pure functions: OCR text in, fields out.
// Same rules as D:\Gayatri\Code\agent-playground\autoread-test\parsers.js (tested there).

// ---------------------------------------------------------------
// Passport: machine readable zone (MRZ), ICAO 9303 TD3 (2 x 44)
// ---------------------------------------------------------------
const MRZ_WEIGHTS = [7, 3, 1];

function mrzCharValue(ch) {
  if (ch >= "0" && ch <= "9") return ch.charCodeAt(0) - 48;
  if (ch >= "A" && ch <= "Z") return ch.charCodeAt(0) - 55;
  return 0; // '<' and anything else
}

function mrzCheckDigit(value) {
  let sum = 0;
  for (let i = 0; i < value.length; i++) sum += mrzCharValue(value[i]) * MRZ_WEIGHTS[i % 3];
  return String(sum % 10);
}

// Common OCR mix-ups, applied only where the MRZ position must be a digit / letter
const TO_DIGIT = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", B: "8", G: "6", T: "7" };
const TO_LETTER = { "0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G" };
const digits = (s) => s.split("").map((c) => TO_DIGIT[c] || c).join("");
const letters = (s) => s.split("").map((c) => TO_LETTER[c] || c).join("");

function cleanMrzLine(line) {
  return String(line || "")
    .toUpperCase()
    .replace(/[«‹]/g, "<")
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9<]/g, "<");
}

function mrzDate(yymmdd, isExpiry) {
  if (!/^\d{6}$/.test(yymmdd)) return "";
  const yy = Number(yymmdd.slice(0, 2));
  const nowYY = new Date().getFullYear() % 100;
  // Expiry dates are in the future; birth dates are in the past
  const century = isExpiry ? 2000 : yy > nowYY ? 1900 : 2000;
  return `${yymmdd.slice(4, 6)}-${yymmdd.slice(2, 4)}-${century + yy}`;
}

// Finds the two MRZ lines in OCR text (or takes them directly) and parses them.
function findMrzLines(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map(cleanMrzLine)
    .filter((l) => l.length >= 30);
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].startsWith("P") && lines[i].includes("<<")) return [lines[i], lines[i + 1]];
  }
  // Fallback: the two longest lines full of '<'
  const candidates = lines.filter((l) => (l.match(/</g) || []).length >= 3);
  return candidates.length >= 2 ? candidates.slice(-2) : null;
}

function parsePassportMrz(text) {
  const found = findMrzLines(text);
  if (!found) return { ok: false, reason: "Could not find the 2-line strip (MRZ) at the bottom of the photo page." };
  const l1 = (found[0] + "<".repeat(44)).slice(0, 44);
  const l2 = (found[1] + "<".repeat(44)).slice(0, 44);

  const issuer = letters(l1.slice(2, 5)).replace(/</g, "");
  // Names have no check digit. OCR often reads the '<' filler as K or L
  // ("<<<<" -> "<K<KKLLL"), so cut at the first run of filler-like characters
  // and flag the names for a manual check if that run was not pure '<'.
  let nameZone = l1.slice(5);
  let namesClean = true;
  const filler = nameZone.search(/<[<KLC]{2,}(?=[<KLC]*$)/);
  if (filler >= 0) {
    if (/[^<]/.test(nameZone.slice(filler))) namesClean = false;
    nameZone = nameZone.slice(0, filler);
  }
  const names = nameZone.split("<<");
  const tidy = (s) => letters(s).replace(/</g, " ").split(" ").filter((w) => w.length > 1).join(" ");
  const surname = tidy(names[0] || "");
  const given = tidy(names.slice(1).join("<"));

  const number = l2.slice(0, 9);
  const numberCheck = digits(l2[9]);
  const nationality = letters(l2.slice(10, 13)).replace(/</g, "");
  const dob = digits(l2.slice(13, 19));
  const dobCheck = digits(l2[19]);
  const sex = { M: "Male", F: "Female" }[l2[20]] || "Unspecified";
  const expiry = digits(l2.slice(21, 27));
  const expiryCheck = digits(l2[27]);

  const numberOk = mrzCheckDigit(number) === numberCheck;
  const dobOk = mrzCheckDigit(dob) === dobCheck;
  const expiryOk = mrzCheckDigit(expiry) === expiryCheck;

  return {
    ok: true,
    mrz: [l1, l2],
    fields: [
      { key: "passportNumber", label: "Passport number", value: number.replace(/</g, ""), confident: numberOk },
      { key: "surname", label: "Surname", value: surname, confident: namesClean && surname.length > 1 },
      { key: "givenNames", label: "Given names", value: given, confident: namesClean && given.length > 1 },
      { key: "dateOfBirth", label: "Date of birth", value: mrzDate(dob, false), confident: dobOk },
      { key: "gender", label: "Gender", value: sex, confident: sex !== "Unspecified" },
      { key: "nationality", label: "Nationality", value: nationality, confident: /^[A-Z]{3}$/.test(nationality) },
      { key: "issuingCountry", label: "Issuing country", value: issuer, confident: /^[A-Z]{3}$/.test(issuer) },
      { key: "dateOfExpiry", label: "Date of expiry", value: mrzDate(expiry, true), confident: expiryOk },
    ],
    checks: { numberOk, dobOk, expiryOk },
  };
}

// ---------------------------------------------------------------
// Passport printed page: place and date of issue (not in the MRZ strip)
// ---------------------------------------------------------------
const PAGE_DATE = /\b(\d{2})\s?[-/.]\s?(\d{2})\s?[-/.]\s?(\d{4})\b/g;
const dmyNumber = (dmy) => { const [d, m, y] = dmy.split("-"); return Number(`${y}${m}${d}`); };

// Indian passports run 10 years (5 for minors) and end the day before the anniversary
function matchesValidity(issue, expiry) {
  const [d, m, y] = issue.split("-").map(Number);
  return [10, 5].some((years) => {
    const end = new Date(y + years, m - 1, d - 1);
    const s = `${String(end.getDate()).padStart(2, "0")}-${String(end.getMonth() + 1).padStart(2, "0")}-${end.getFullYear()}`;
    return s === expiry;
  });
}

/**
 * Reads place and date of issue from the OCR text of the whole photo page.
 * @param {string} text  OCR text of the page
 * @param {Array} mrzFields  fields from parsePassportMrz (to know DOB, expiry and names)
 */
function parsePassportPage(text, mrzFields = [], mrzLine1 = "") {
  const value = (key) => (mrzFields.find((f) => f.key === key) || {}).value || "";
  const dob = value("dateOfBirth");
  const expiry = value("dateOfExpiry");
  // Skip the MRZ strip lines (they contain '<' fillers)
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/<{2,}|<K<|^P</.test(l));
  const datesIn = (s) => [...String(s).matchAll(PAGE_DATE)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);

  // Date of issue: a date on (or just below) the "Date of issue" label, else any other page date
  // that is not the birth or expiry date and falls between them
  const labelIdx = lines.findIndex((l) => /date\s*of\s*issue/i.test(l));
  const near = labelIdx >= 0 ? datesIn(lines.slice(labelIdx, labelIdx + 2).join(" ")) : [];
  const usable = (d) => d !== dob && d !== expiry && (!dob || dmyNumber(d) > dmyNumber(dob)) && (!expiry || dmyNumber(d) < dmyNumber(expiry));
  const issue = near.find(usable) || datesIn(text).find(usable) || "";

  // Place of issue: text after the label, or the line below it, without dates or known values
  let place = "";
  const placeIdx = lines.findIndex((l) => /place\s*of\s*issue/i.test(l));
  if (placeIdx >= 0) {
    const known = new Set([value("surname"), ...value("givenNames").split(" "), value("nationality"), "IND", "INDIA", "REPUBLIC"].filter(Boolean).map((s) => s.toUpperCase()));
    const clean = (s) => s.replace(PAGE_DATE, " ").replace(/place\s*of\s*issue|date\s*of\s*(issue|expiry|birth)|nationality|sex/gi, " ")
      .split(/[^A-Za-z]+/).filter((w) => w.length > 2 && !known.has(w.toUpperCase())).join(" ").trim();
    place = clean(lines[placeIdx]) || clean(lines[placeIdx + 1] || "");
    place = place.toUpperCase();
  }

  // Names from the printed "Surname" / "Given name(s)" rows. OCR often misreads the '<<' between
  // surname and given names in the strip, so the printed names are more reliable. They count as
  // confirmed when the same letters appear in the strip's first line.
  // Labels sit in two columns ("Surname  Sex" over "PRAJAPATI  F"), so keep only name-like words:
  // no label words, no single letters or dates, and (when the strip was read) words found in the strip.
  const mrzLetters = String(mrzLine1 || "").toUpperCase().replace(/[^A-Z]/g, "");
  const LABEL_WORDS = /^(SURNAME|GIVEN|NAMES?|SEX|DATE|OF|ISSUE|EXPIRY|BIRTH|PLACE|NATIONALITY|PASSPORT|NO|TYPE|CODE|COUNTRY|INDIAN|IND)$/;
  const nameWords = (line) => String(line || "").toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/)
    .filter((w) => w.length > 1 && !LABEL_WORDS.test(w) && (!mrzLetters || mrzLetters.includes(w)));
  const nameAfter = (re) => {
    const i = lines.findIndex((l) => re.test(l));
    if (i < 0) return "";
    const same = nameWords(lines[i].replace(re, " "));
    return (same.length ? same : nameWords(lines[i + 1])).join(" ");
  };
  const inStrip = (v) => Boolean(v && mrzLetters.includes(v.replace(/\s/g, "")));
  const surname = nameAfter(/surname/i);
  const givenNames = nameAfter(/given\s*name\(?s?\)?/i);

  return [
    ...(surname ? [{ key: "surname", label: "Surname", value: surname, confident: inStrip(surname) }] : []),
    ...(givenNames ? [{ key: "givenNames", label: "Given names", value: givenNames, confident: inStrip(givenNames) }] : []),
    { key: "placeOfIssue", label: "Place of issue", value: place, confident: false },
    { key: "dateOfIssue", label: "Date of issue", value: issue, confident: Boolean(issue && expiry && matchesValidity(issue, expiry)) },
  ];
}

// ---------------------------------------------------------------
// Aadhaar back side: the address (ends with the 6-digit PIN code)
// ---------------------------------------------------------------
const NOT_ADDRESS = /uidai|help@|www\.|1947|aadhaar|unique identification|government|\bvid\b|specimen|sample for testing|not a real|\(sample\)/i;

function parseAadhaarBack(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const isNumberLine = (l) => /\d{4}\s?\d{4}\s?\d{4}/.test(l);
  const pinIdx = lines.findIndex((l) => /\b[1-9]\d{2}\s?\d{3}\b/.test(l) && !isNumberLine(l));
  const labelIdx = lines.findIndex((l) => /^(address|पता)\b/i.test(l) || /\baddress\s*:/i.test(l));

  let picked = [];
  if (labelIdx >= 0) {
    const end = pinIdx > labelIdx ? pinIdx : Math.min(lines.length - 1, labelIdx + 4);
    picked = lines.slice(labelIdx, end + 1);
    picked[0] = picked[0].replace(/^.*?(address|पता)\s*[:-]?\s*/i, "");
  } else if (pinIdx >= 0) {
    picked = lines.slice(Math.max(0, pinIdx - 3), pinIdx + 1);
  }
  const address = picked
    .map((l) => l.replace(/[\s,]+$/, "").replace(/^[\s,]+/, ""))
    .filter((l) => l && !NOT_ADDRESS.test(l) && !isNumberLine(l))
    .join(", ")
    .trim();
  const pin = (address.match(/\b([1-9]\d{2})\s?(\d{3})\b/) || []).slice(1).join("");

  if (!address) return { ok: false, reason: "Could not find the address on the back side." };
  return {
    ok: true,
    fields: [{ key: "address", label: "Address", value: address, confident: false }],
    pin,
  };
}

// ---------------------------------------------------------------
// Aadhaar: 12 digits, Verhoeff check digit, first digit 2-9
// ---------------------------------------------------------------
const VD = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VP = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];
const VINV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

function verhoeffValid(num) {
  let c = 0;
  const d = String(num).split("").reverse().map(Number);
  for (let i = 0; i < d.length; i++) c = VD[c][VP[i % 8][d[i]]];
  return c === 0;
}

function verhoeffCheckDigit(num) {
  let c = 0;
  const d = String(num).split("").reverse().map(Number);
  for (let i = 0; i < d.length; i++) c = VD[c][VP[(i + 1) % 8][d[i]]];
  return String(VINV[c]);
}

// Masked Aadhaar as printed on "masked" e-Aadhaar: XXXX XXXX 1234
function isMaskedAadhaar(num) {
  return /^[X×*]{4}\s?[X×*]{4}\s?\d{4}$/i.test(String(num || "").trim());
}

function isValidAadhaar(num) {
  const n = String(num || "").replace(/\s/g, "");
  return /^[2-9]\d{11}$/.test(n) && verhoeffValid(n);
}

function formatAadhaar(n) {
  return n.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3");
}

function findDate(text) {
  const m = text.match(/\b(\d{2})[-/.](\d{2})[-/.](\d{4})\b/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

function parseAadhaar(text) {
  const t = String(text || "");
  // Candidates: 4-4-4 groups; skip 16-digit VIDs
  const candidates = [];
  const re = /(?<!\d ?)(\d{4}) ?(\d{4}) ?(\d{4})(?! ?\d)/g;
  let m;
  while ((m = re.exec(t))) candidates.push(m[1] + m[2] + m[3]);
  const loose = (t.match(/[0-9OoIlSB ]{14,16}/g) || [])
    .map((s) => digits(s.toUpperCase()).replace(/\s/g, ""))
    .filter((s) => /^\d{12}$/.test(s));
  const all = [...new Set([...candidates, ...loose])];
  const valid = all.find(isValidAadhaar);
  // Masked Aadhaar: only the last 4 digits are printed (XXXX XXXX 1234)
  const maskedMatch = !valid && t.match(/[X×*]{4}\s?[X×*]{4}\s?(\d{4})(?!\d)/i);
  const masked = maskedMatch ? `XXXX XXXX ${maskedMatch[1]}` : "";
  const number = valid || all[0] || "";

  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const dobIdx = lines.findIndex((l) => /(DOB|Date of Birth|Year of Birth|जन्म)/i.test(l));
  let dob = "";
  if (dobIdx >= 0) dob = findDate(lines[dobIdx]) || ((lines[dobIdx].match(/\b(19|20)\d{2}\b/) || [""])[0]);
  if (!dob) dob = findDate(t);
  const gender = /\bFEMALE\b/i.test(t) ? "Female" : /\bMALE\b/i.test(t) ? "Male" : "";
  // Name: the English line just above the DOB line
  let name = "";
  if (dobIdx > 0) {
    for (let i = dobIdx - 1; i >= 0 && i >= dobIdx - 3; i--) {
      if (/^[A-Za-z][A-Za-z .]{2,}$/.test(lines[i]) && !/government|india|unique/i.test(lines[i])) { name = lines[i]; break; }
    }
  }

  if (!number && !masked) return { ok: false, reason: "Could not find a 12-digit Aadhaar number." };
  return {
    ok: true,
    masked: Boolean(masked && !number),
    fields: [
      { key: "aadhaarNumber", label: "Aadhaar number", value: number ? formatAadhaar(number) : masked, confident: Boolean(valid) },
      { key: "name", label: "Name", value: name, confident: Boolean(name) },
      { key: "dateOfBirth", label: "Date of birth", value: dob, confident: Boolean(dob) },
      { key: "gender", label: "Gender", value: gender, confident: Boolean(gender) },
    ],
    checks: { checkDigitOk: Boolean(valid) },
  };
}

// ---------------------------------------------------------------
// Shared: value on the line after a label, or after the label on the same line
// ---------------------------------------------------------------
function valueAfterLabel(lines, labelRe) {
  const i = lines.findIndex((l) => labelRe.test(l));
  if (i < 0) return "";
  const same = lines[i].replace(new RegExp(`^.*?${labelRe.source}\\s*[:.-]?\\s*`, "i"), "").trim();
  return same || (lines[i + 1] || "").trim();
}
const datesOf = (s) => [...String(s || "").matchAll(/\b(\d{2})[-/.](\d{2})[-/.](\d{4})\b/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
const dmyKey = (d) => d.split("-").reverse().join("");

// ---------------------------------------------------------------
// Driving licence (India): state code + RTO + year + 7 digits, e.g. MH12 20110012345
// ---------------------------------------------------------------
const DL_RE = /\b([A-Z]{2})[-\s]?(\d{2})[-\s]?((?:19|20)\d{2})[-\s]?(\d{7})\b/;

function isValidDrivingLicence(num) {
  return DL_RE.test(String(num || "").toUpperCase().trim());
}

function parseDrivingLicence(text) {
  const t = String(text || "").toUpperCase();
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const m = t.match(DL_RE);
  const number = m ? `${m[1]}${m[2]} ${m[3]}${m[4]}` : valueAfterLabel(lines, /(DL|licence|license)\s*no/i).split(/\s{2,}/)[0];
  const dob = datesOf(valueAfterLabel(lines, /(DOB|date of birth)/i))[0] || "";
  const validTill = datesOf(valueAfterLabel(lines, /(valid\s*(till|upto|up to)|validity)/i))[0]
    || datesOf(text).filter((d) => d !== dob).sort((a, b) => dmyKey(b).localeCompare(dmyKey(a)))[0] || "";
  const issued = datesOf(valueAfterLabel(lines, /(date of issue|issue date|DOI)/i))[0] || "";
  const name = valueAfterLabel(lines, /^name\b/i).replace(/[^A-Za-z .]/g, "").trim();
  if (!number) return { ok: false, reason: "Could not find the licence number." };
  return {
    ok: true,
    fields: [
      { key: "number", label: "Licence number", value: number, confident: Boolean(m) },
      { key: "name", label: "Name", value: name, confident: false },
      { key: "dateOfBirth", label: "Date of birth", value: dob, confident: Boolean(dob) },
      { key: "dateOfIssue", label: "Date of issue", value: issued, confident: false },
      { key: "dateOfExpiry", label: "Valid till", value: validTill, confident: false },
    ],
  };
}

// ---------------------------------------------------------------
// Voter ID (EPIC): 3 letters + 7 digits, e.g. ABC1234567
// ---------------------------------------------------------------
function isValidVoterId(num) {
  return /^[A-Z]{3}\d{7}$/.test(String(num || "").toUpperCase().trim());
}

function parseVoterId(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const tokens = String(text || "").toUpperCase().match(/\b[A-Z0-9]{10}\b/g) || [];
  const epic = tokens.map((x) => letters(x.slice(0, 3)) + digits(x.slice(3))).find(isValidVoterId) || "";
  const name = valueAfterLabel(lines, /(elector'?s\s*name|^name)/i).replace(/[^A-Za-z .]/g, "").trim();
  const relativeName = valueAfterLabel(lines, /(father'?s|husband'?s|mother'?s)\s*name/i).replace(/[^A-Za-z .]/g, "").trim();
  const gender = /\bFEMALE\b/i.test(text) ? "Female" : /\bMALE\b/i.test(text) ? "Male" : "";
  const dob = datesOf(valueAfterLabel(lines, /(date of birth|DOB)/i))[0] || datesOf(text)[0] || "";
  if (!epic) return { ok: false, reason: "Could not find the EPIC number (3 letters and 7 digits)." };
  return {
    ok: true,
    fields: [
      { key: "number", label: "EPIC number", value: epic, confident: true },
      { key: "name", label: "Name", value: name, confident: false },
      { key: "relativeName", label: "Father's / husband's name", value: relativeName, confident: false },
      { key: "gender", label: "Gender", value: gender, confident: Boolean(gender) },
      { key: "dateOfBirth", label: "Date of birth", value: dob, confident: false },
    ],
  };
}

// ---------------------------------------------------------------
// PAN: AAAAA9999A, 4th letter is the holder type (P = person)
// ---------------------------------------------------------------
function fixPan(raw) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== 10) return s;
  return letters(s.slice(0, 5)) + digits(s.slice(5, 9)) + letters(s.slice(9));
}

function isValidPan(pan) {
  return /^[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]$/.test(pan);
}

function parsePan(text) {
  const t = String(text || "");
  const tokens = t.toUpperCase().match(/[A-Z0-9]{10}/g) || [];
  const fixed = tokens.map(fixPan);
  const valid = fixed.find(isValidPan);
  const number = valid || fixed.find((p) => /^[A-Z]{5}\d{4}[A-Z]$/.test(p)) || "";
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const nameIdx = lines.findIndex((l) => /^name\b/i.test(l) || /\/\s*name/i.test(l));
  const fatherIdx = lines.findIndex((l) => /father/i.test(l));
  const upperLine = (i) => (i >= 0 && lines[i] && /^[A-Z][A-Z .]{2,}$/.test(lines[i]) ? lines[i] : "");
  const name = upperLine(nameIdx + 1);
  const father = upperLine(fatherIdx + 1);
  const dob = findDate(t);

  if (!number) return { ok: false, reason: "Could not find a PAN number (format ABCDE1234F)." };
  return {
    ok: true,
    fields: [
      { key: "panNumber", label: "PAN number", value: number, confident: Boolean(valid) },
      { key: "name", label: "Name", value: name, confident: Boolean(name) },
      { key: "fatherName", label: "Father's name", value: father, confident: Boolean(father) },
      { key: "dateOfBirth", label: "Date of birth", value: dob, confident: Boolean(dob) },
    ],
    checks: { formatOk: Boolean(valid) },
  };
}

// ---------------------------------------------------------------
// Guess the document type from the text
// ---------------------------------------------------------------
function detectType(text) {
  const t = String(text || "").toUpperCase();
  if (findMrzLines(t) || /REPUBLIC OF INDIA|PASSPORT/.test(t)) return "passport";
  if (/INCOME TAX|PERMANENT ACCOUNT/.test(t) || /[A-Z]{5}\d{4}[A-Z]/.test(t)) return "pan";
  if (/AADHAAR|UNIQUE IDENTIFICATION|GOVERNMENT OF INDIA/.test(t) || /\d{4}\s\d{4}\s\d{4}/.test(t)) return "aadhaar";
  return "unknown";
}

export {
  mrzCheckDigit, parsePassportMrz, findMrzLines, parsePassportPage,
  verhoeffValid, verhoeffCheckDigit, isValidAadhaar, isMaskedAadhaar, parseAadhaar, parseAadhaarBack,
  isValidDrivingLicence, parseDrivingLicence, isValidVoterId, parseVoterId,
  isValidPan, parsePan, detectType,
};
