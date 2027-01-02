// Release V9 · Quote requests (2026-12-26): files and text of a message.
// The same limits as QuoteFileStore.cs on the server, checked here first so the user hears it before sending.
export const QUOTE_FILE_TYPES = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
export const MAX_QUOTE_FILES = 10;
export const MAX_QUOTE_FILE_MB = 10;
export const MAX_QUOTE_TOTAL_MB = 18;
const MB = 1024 * 1024;

/** "" when the files can be sent in one email */
export const quoteFilesError = (files) => {
  if (files.length > MAX_QUOTE_FILES) return `Attach up to ${MAX_QUOTE_FILES} files.`;
  for (const { name, size } of files) {
    if (!QUOTE_FILE_TYPES.split(",").some((type) => name.toLowerCase().endsWith(type))) return `${name}: only PDF, Word, Excel, JPG and PNG files can be attached.`;
    if (size === 0) return `${name} is empty.`;
    if (size > MAX_QUOTE_FILE_MB * MB) return `${name} is larger than ${MAX_QUOTE_FILE_MB} MB.`;
  }
  return files.reduce((sum, f) => sum + f.size, 0) > MAX_QUOTE_TOTAL_MB * MB
    ? `The files together are larger than ${MAX_QUOTE_TOTAL_MB} MB, which is too big for an email.` : "";
};

/** True when a rich text box holds no text */
export const isEmptyText = (html) => !html.replace(/<[^>]*>/g, " ").replace(/&nbsp;|\u200B|\uFEFF/g, " ").trim();

export const fileSize = (bytes) => (bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MB).toFixed(1)} MB`);
