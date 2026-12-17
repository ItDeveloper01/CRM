// PROTOTYPE: sample data for the Phone Book family / documents screens.
// Kept in memory only. Nothing here reaches the CRM database.

// Document types and helpers live in documentConfig.js (re-exported here for older imports).
export * from "./documentConfig";

export const RELATIONS = [
  "Wife", "Husband", "Son", "Daughter", "Father", "Mother", "Brother", "Sister",
  "Grandfather", "Grandmother", "Grandson", "Granddaughter", "Uncle", "Aunt",
  "Nephew", "Niece", "Cousin", "Father-in-law", "Mother-in-law", "Son-in-law",
  "Daughter-in-law", "Brother-in-law", "Sister-in-law", "Friend", "Colleague", "Other",
];

// How the relation reads from the other person's side, given the main contact's gender.
// e.g. Daksh (Male) adds a Nephew -> on the nephew's profile Daksh shows as Uncle.
const INVERSE = {
  Wife: ["Husband", "Wife"], Husband: ["Husband", "Wife"],
  Son: ["Father", "Mother"], Daughter: ["Father", "Mother"],
  Father: ["Son", "Daughter"], Mother: ["Son", "Daughter"],
  Brother: ["Brother", "Sister"], Sister: ["Brother", "Sister"],
  Grandfather: ["Grandson", "Granddaughter"], Grandmother: ["Grandson", "Granddaughter"],
  Grandson: ["Grandfather", "Grandmother"], Granddaughter: ["Grandfather", "Grandmother"],
  Uncle: ["Nephew", "Niece"], Aunt: ["Nephew", "Niece"],
  Nephew: ["Uncle", "Aunt"], Niece: ["Uncle", "Aunt"],
  Cousin: ["Cousin", "Cousin"],
  "Father-in-law": ["Son-in-law", "Daughter-in-law"], "Mother-in-law": ["Son-in-law", "Daughter-in-law"],
  "Son-in-law": ["Father-in-law", "Mother-in-law"], "Daughter-in-law": ["Father-in-law", "Mother-in-law"],
  "Brother-in-law": ["Brother-in-law", "Sister-in-law"], "Sister-in-law": ["Brother-in-law", "Sister-in-law"],
  Friend: ["Friend", "Friend"], Colleague: ["Colleague", "Colleague"], Other: ["Other", "Other"],
};

export const inverseRelation = (relation, mainGender) =>
  (INVERSE[relation] || ["Other", "Other"])[mainGender === "Female" ? 1 : 0];


// Main contact shown on the prototype screen
export const MAIN_CONTACT = {
  id: "c-daksh",
  prefix: "Mr.",
  firstName: "Daksh",
  lastName: "Prajapati",
  gender: "Male",
  phone: "+91 8485879820",
  email: "daksh.p@example.com",
  branch: "Pune HO",
};

// Other phone book contacts, used by the "search phone book" box
export const PHONE_BOOK = [
  { id: "c-priya", firstName: "Priya", lastName: "Prajapati", phone: "+91 9822011223", branch: "Pune HO", gender: "Female", dob: "1992-03-12" },
  { id: "c-ramesh", firstName: "Ramesh", lastName: "Prajapati", phone: "+91 9422055667", branch: "Pune HO", gender: "Male", dob: "1960-01-02" },
  { id: "c-rohank", firstName: "Rohan", lastName: "Kulkarni", phone: "98900 12121", branch: "Thane", gender: "Male", dob: "1995-06-18" },
  { id: "c-aarti", firstName: "Aarti", lastName: "Shah", phone: "90110 44556", branch: "Thane", gender: "Female", dob: "1988-11-30" },
  { id: "c-kiran", firstName: "Kiran", lastName: "Joshi", phone: "97300 88990", branch: "PCMC", gender: "Male", dob: "1979-09-09" },
  { id: "c-meera", firstName: "Meera", lastName: "Rao", phone: "99700 33445", branch: "Nashik", gender: "Female", dob: "1990-02-14" },
];

export const INITIAL_PEOPLE = [
  { id: "self", firstName: "Daksh", lastName: "Prajapati", relation: "Self", gender: "Male", dob: "1990-07-21", phone: "+91 8485879820", contactId: "c-daksh" },
  { id: "p-priya", firstName: "Priya", lastName: "Prajapati", relation: "Wife", gender: "Female", dob: "1992-03-12", phone: "+91 9822011223", contactId: "c-priya" },
  { id: "p-aarav", firstName: "Aarav", lastName: "Prajapati", relation: "Son", gender: "Male", dob: "2018-08-05", phone: "", contactId: null },
  { id: "p-anaya", firstName: "Anaya", lastName: "Prajapati", relation: "Daughter", gender: "Female", dob: "2025-09-10", phone: "", contactId: null },
  { id: "p-ramesh", firstName: "Ramesh", lastName: "Prajapati", relation: "Father", gender: "Male", dob: "1960-01-02", phone: "+91 9422055667", contactId: "c-ramesh" },
];

const inMonths = (m) => {
  const d = new Date();
  d.setMonth(d.getMonth() + m);
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
};

// Date of issue for a passport that expires on `expiry` (dd-mm-yyyy) after `years`
const issuedFor = (expiry, years) => {
  const [d, m, y] = expiry.split("-").map(Number);
  const t = new Date(y - years, m - 1, d + 1);
  return `${String(t.getDate()).padStart(2, "0")}-${String(t.getMonth() + 1).padStart(2, "0")}-${t.getFullYear()}`;
};

export const INITIAL_DOCUMENTS = [
  { id: "d1", personId: "self", type: "passport", fields: { number: "Z1234567", surname: "PRAJAPATI", givenNames: "DAKSH", dateOfBirth: "21-07-1990", gender: "Male", nationality: "IND", placeOfIssue: "Pune", dateOfIssue: "15-02-2021", dateOfExpiry: "14-02-2031" }, addedOn: "01-12-2026" },
  { id: "d2", personId: "self", type: "aadhaar", fields: { number: "2341 2341 2346", name: "Daksh Prajapati", dateOfBirth: "21-07-1990", gender: "Male", address: "Flat 12, Sample Society, Kothrud, Pune, Maharashtra 411038" }, addedOn: "01-12-2026" },
  { id: "d3", personId: "self", type: "pan", fields: { number: "ABCPP1234F", name: "DAKSH PRAJAPATI", fatherName: "RAMESH PRAJAPATI", dateOfBirth: "21-07-1990" }, addedOn: "01-12-2026" },
  { id: "d4", personId: "self", type: "photo", fields: { size: "India passport / visa 35 x 45 mm", background: "White", takenOn: "01-12-2026" }, addedOn: "01-12-2026" },
  { id: "d9", personId: "self", type: "photo", fields: { size: "USA 2 x 2 in (51 x 51 mm)", background: "White", takenOn: "01-12-2026" }, addedOn: "01-12-2026" },
  { id: "d10", personId: "self", type: "drivingLicence", fields: { number: "MH12 20110012345", name: "DAKSH PRAJAPATI", dateOfBirth: "21-07-1990", dateOfIssue: "10-08-2011", dateOfExpiry: "20-07-2030" }, addedOn: "01-12-2026" },
  { id: "d5", personId: "p-priya", type: "passport", fields: { number: "Y2345678", surname: "PRAJAPATI", givenNames: "PRIYA", dateOfBirth: "12-03-1992", gender: "Female", nationality: "IND", placeOfIssue: "Mumbai", dateOfIssue: "11-10-2020", dateOfExpiry: "10-10-2030" }, addedOn: "02-12-2026" },
  { id: "d6", personId: "p-priya", type: "aadhaar", fields: { number: "4821 7730 1196", name: "Priya Prajapati", dateOfBirth: "12-03-1992", gender: "Female", address: "Flat 12, Sample Society, Kothrud, Pune, Maharashtra 411038" }, addedOn: "02-12-2026" },
  { id: "d7", personId: "p-aarav", type: "passport", fields: { number: "Y7654321", surname: "PRAJAPATI", givenNames: "AARAV", dateOfBirth: "05-08-2018", gender: "Male", nationality: "IND", placeOfIssue: "Pune", dateOfIssue: issuedFor(inMonths(4), 5), dateOfExpiry: inMonths(4) }, addedOn: "03-12-2026" },
  { id: "d8", personId: "p-ramesh", type: "aadhaar", fields: { number: "5123 4512 3457", name: "Ramesh Prajapati", dateOfBirth: "02-01-1960", gender: "Male", address: "House 4, Old Market Road, Satara, Maharashtra 415001" }, addedOn: "03-12-2026" },
  { id: "d11", personId: "p-ramesh", type: "voterId", fields: { number: "RJP2345671", name: "Ramesh Prajapati", relativeName: "Govind Prajapati", gender: "Male", dateOfBirth: "02-01-1960" }, addedOn: "03-12-2026" },
];

export const INITIAL_GROUPS = [
  { id: "g1", name: "Kerala family trip, Jan 2027", members: ["self", "p-priya", "p-aarav", "p-ramesh"] },
];

export const INITIAL_PREFERENCES = {
  hobbies: ["Photography", "Trekking", "Cooking"],
  interests: ["Beaches", "Pilgrimage"],
  destinations: ["Bali", "Switzerland"],
  travelStyle: "Comfort",
  food: "Pure veg",
  seat: "Window",
  frequentFlyer: [{ airline: "IndiGo", number: "6E-12345678" }],
};

export const PREFERENCE_OPTIONS = {
  hobbies: ["Photography", "Trekking", "Cooking", "Reading", "Music", "Cricket", "Yoga", "Painting", "Gardening", "Cycling"],
  interests: ["Beaches", "Pilgrimage", "Adventure", "Wildlife", "Honeymoon", "Cruises", "Hill stations", "Heritage", "Shopping"],
  travelStyle: ["Budget", "Comfort", "Luxury"],
  food: ["Pure veg", "Jain", "Non-veg", "Vegan"],
  seat: ["Window", "Aisle", "No preference"],
};

export const PRINT_REASONS = [
  "Visa application",
  "Visa for Dubai booking",
  "Air ticket booking",
  "Hotel check-in",
  "Customer asked for a copy",
];
