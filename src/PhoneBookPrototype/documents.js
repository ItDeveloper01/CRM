// Document components for reuse in any screen (Phone Book, Lead generation, Bookings, ...).
// They depend only on ./ui, ./documentConfig and the readers: no Phone Book code, no sample data.
// How to use: see DOCUMENTS-REUSE.md in this folder.

export { default as AddDocumentDialog } from "./AddDocumentDialog";
export { default as DocumentTiles } from "./DocumentsTab";
export { default as PrintDocuments } from "./PrintDocuments";
export { default as RequestDocumentsDialog } from "./RequestDocumentsDialog";
export { readDocument, readAadhaarBack } from "./documentReader";
export { isValidAadhaar, isValidPan } from "./documentParsers";
export {
  DOC_TYPES, DOC_FIELDS, docLabel, requiredDocs, expiryState, maskNumber, parseDmy, todayDmy,
} from "./documentConfig";
