// Document types, their fields and date / status helpers.
// No sample data and no Phone Book dependencies: safe to reuse in other screens
// (Leads, Bookings, ...). To add a document type, add it to DOC_TYPES and DOC_FIELDS.

// multiple: a person can have several (e.g. photos in different sizes, extra documents).
// readable: auto-read from the image is available.
// sides: names of the two main image slots; pages: suggested names for extra pages.
export const DOC_TYPES = [
  { key: "passport", label: "Passport", readable: true, sides: ["Photo page", "Address page"], pages: ["Cover page", "Inner left page", "Visa page", "Other page"] },
  { key: "aadhaar", label: "Aadhaar", readable: true },
  { key: "pan", label: "PAN", readable: true, sides: ["Front", ""] },
  { key: "photo", label: "Photo", multiple: true, sides: ["Photo", ""] },
  { key: "birthCertificate", label: "Birth certificate" },
  { key: "drivingLicence", label: "Driving licence", readable: true },
  { key: "voterId", label: "Voter ID", readable: true },
  { key: "other", label: "Other document", multiple: true },
];

export const docType = (key) => DOC_TYPES.find((d) => d.key === key) || { key, label: key };
export const docLabel = (key) => docType(key).label;

// Name of one document, e.g. "Photo · Schengen 35 x 45 mm" or the name typed for an "Other document"
export const docTitle = (doc) => {
  if (!doc) return "";
  if (doc.type === "other") return doc.fields?.name || "Other document";
  if (doc.type === "photo" && doc.fields?.size) return `Photo · ${doc.fields.size}`;
  return docLabel(doc.type);
};

// Photo sizes asked for by different countries (pick one or type your own)
export const PHOTO_SIZES = [
  "India passport / visa 35 x 45 mm",
  "India OCI 51 x 51 mm",
  "Schengen 35 x 45 mm",
  "UK 35 x 45 mm",
  "USA 2 x 2 in (51 x 51 mm)",
  "Canada 50 x 70 mm",
  "UAE 43 x 55 mm",
  "China 33 x 48 mm",
  "Japan 45 x 45 mm",
  "Malaysia 35 x 50 mm",
  "Singapore 35 x 45 mm",
  "Australia 35 x 45 mm",
];

// The fields each document type stores. "number" marks the main number (required and checked);
// "required" marks other required fields; "options" gives suggestions to pick from.
export const DOC_FIELDS = {
  passport: [
    { key: "number", label: "Passport number", number: true },
    { key: "surname", label: "Surname" },
    { key: "givenNames", label: "Given names" },
    { key: "dateOfBirth", label: "Date of birth", placeholder: "dd-mm-yyyy" },
    { key: "gender", label: "Gender" },
    { key: "nationality", label: "Nationality" },
    { key: "placeOfIssue", label: "Place of issue" },
    { key: "dateOfIssue", label: "Date of issue", placeholder: "dd-mm-yyyy" },
    { key: "dateOfExpiry", label: "Date of expiry", placeholder: "dd-mm-yyyy" },
  ],
  aadhaar: [
    { key: "number", label: "Aadhaar number", number: true, placeholder: "12 digits" },
    { key: "name", label: "Name as on card" },
    { key: "dateOfBirth", label: "Date of birth", placeholder: "dd-mm-yyyy" },
    { key: "gender", label: "Gender" },
    { key: "address", label: "Address (back side)", wide: true },
  ],
  pan: [
    { key: "number", label: "PAN number", number: true, placeholder: "ABCDE1234F" },
    { key: "name", label: "Name" },
    { key: "fatherName", label: "Father's name" },
    { key: "dateOfBirth", label: "Date of birth", placeholder: "dd-mm-yyyy" },
  ],
  photo: [
    { key: "size", label: "Size / country", required: true, options: PHOTO_SIZES, wide: true },
    { key: "background", label: "Background", options: ["White", "Off-white", "Light grey", "Light blue"] },
    { key: "takenOn", label: "Photo taken on", placeholder: "dd-mm-yyyy" },
  ],
  birthCertificate: [
    { key: "number", label: "Registration number", number: true },
    { key: "name", label: "Child's name" },
    { key: "dateOfBirth", label: "Date of birth", placeholder: "dd-mm-yyyy" },
    { key: "placeOfBirth", label: "Place of birth" },
    { key: "fatherName", label: "Father's name" },
    { key: "motherName", label: "Mother's name" },
    { key: "dateOfRegistration", label: "Date of registration", placeholder: "dd-mm-yyyy" },
  ],
  drivingLicence: [
    { key: "number", label: "Licence number", number: true, placeholder: "MH12 20110012345" },
    { key: "name", label: "Name" },
    { key: "dateOfBirth", label: "Date of birth", placeholder: "dd-mm-yyyy" },
    { key: "dateOfIssue", label: "Date of issue", placeholder: "dd-mm-yyyy" },
    { key: "dateOfExpiry", label: "Valid till", placeholder: "dd-mm-yyyy" },
    { key: "address", label: "Address", wide: true },
  ],
  voterId: [
    { key: "number", label: "EPIC number", number: true, placeholder: "ABC1234567" },
    { key: "name", label: "Name" },
    { key: "relativeName", label: "Father's / husband's name" },
    { key: "gender", label: "Gender" },
    { key: "dateOfBirth", label: "Date of birth", placeholder: "dd-mm-yyyy" },
  ],
  other: [
    { key: "name", label: "Document name", required: true, placeholder: "e.g. Marriage certificate, NOC, bank statement", wide: true },
    { key: "number", label: "Document number" },
    { key: "issuedBy", label: "Issued by" },
    { key: "dateOfExpiry", label: "Valid till", placeholder: "dd-mm-yyyy" },
    { key: "notes", label: "Notes", wide: true },
  ],
};

// Children under this age are infants: a birth certificate is required for them
export const INFANT_AGE = 2;

// Today's date as yyyy-mm-dd; dd-mm-yyyy <-> Date helpers
export const parseDmy = (s) => {
  const m = String(s || "").match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})$/);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
};
export const isoToDmy = (iso) => (iso ? iso.split("-").reverse().join("-") : "");
export const todayDmy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
};

export const ageOn = (dobIso, at = new Date()) => {
  if (!dobIso) return null;
  const d = new Date(dobIso);
  let age = at.getFullYear() - d.getFullYear();
  if (at < new Date(at.getFullYear(), d.getMonth(), d.getDate())) age--;
  return age;
};

// Documents counted as "collected / needed" for a person:
// passport, Aadhaar, PAN (18 and over), a photo, and a birth certificate for infants.
// Driving licence, voter ID and other documents are optional.
export const requiredDocs = (person) => {
  const age = ageOn(person?.dob);
  return [
    "passport", "aadhaar",
    ...(age === null || age >= 18 ? ["pan"] : []),
    "photo",
    ...(age !== null && age < INFANT_AGE ? ["birthCertificate"] : []),
  ];
};

// "expired" | "expiring" (within 6 months) | ""
export const expiryState = (doc) => {
  const exp = parseDmy(doc?.fields?.dateOfExpiry);
  if (!exp) return "";
  const now = new Date();
  if (exp < now) return "expired";
  const sixMonths = new Date(now.getFullYear(), now.getMonth() + 6, now.getDate());
  return exp < sixMonths ? "expiring" : "";
};

export const maskNumber = (type, number) => {
  const n = String(number || "");
  if (!n) return "";
  if (type === "aadhaar") return "XXXX XXXX " + n.replace(/\s/g, "").slice(-4);
  return n.slice(0, 2) + "•".repeat(Math.max(0, n.length - 4)) + n.slice(-2);
};
