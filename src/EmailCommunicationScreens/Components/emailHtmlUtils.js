// =====================================================================
// Email Communication - HTML helpers shared by the composer, templates,
// preview and history screens.
//
// Inline images are stored in the email HTML as <img src="cid:CONTENT_ID">
// (that is what the mail client needs). The browser cannot load cid: URLs,
// and the image endpoint needs the JWT, so for display the images are
// downloaded once and swapped for blob: URLs; before saving, blob: URLs are
// swapped back to cid: and newly pasted/inserted data: images are uploaded.
// =====================================================================

import DOMPurify from "dompurify";
import {
  fetchAdministrativeEmailFile,
  uploadAdministrativeEmailFile,
} from "../../api/emailCommunicationApi";

export const PLACEHOLDER_PATTERN = /\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g;

export const RECIPIENT_TYPES = ["TO", "CC", "BCC"];

export const RECIPIENT_LABELS = { TO: "To", CC: "CC", BCC: "BCC" };

// User statuses, as in UserStatusSelecter.jsx. Any other value found in the
// data is listed after these. Active users are shown by default.
export const USER_STATUSES = ["Active", "Inactive", "Suspended"];

export const USER_STATUS_STYLES = {
  Active: "bg-green-50 text-green-700",
  Inactive: "bg-gray-100 text-gray-600",
  Suspended: "bg-amber-50 text-amber-700",
};

export const getUserStatus = (user) => String(user?.status || "Active").trim() || "Active";

export const getUserStatusList = (users) => {
  const extra = [...new Set((users || []).map(getUserStatus))].filter((s) => !USER_STATUSES.includes(s)).sort();
  return [...USER_STATUSES, ...extra];
};

// Active first, then the other statuses in the order above, then by name.
export const compareUsersByStatus = (a, b) => {
  const order = (u) => {
    const i = USER_STATUSES.indexOf(getUserStatus(u));
    return i === -1 ? USER_STATUSES.length : i;
  };
  return (
    order(a) - order(b) ||
    getUserStatus(a).localeCompare(getUserStatus(b)) ||
    String(a.fullName || a.emailId || "").localeCompare(String(b.fullName || b.emailId || ""))
  );
};

export const STATUS_STYLES = {
  Draft: "bg-gray-100 text-gray-700",
  Queued: "bg-amber-50 text-amber-700",
  Processing: "bg-blue-50 text-blue-700",
  Sent: "bg-green-50 text-green-700",
  Failed: "bg-red-50 text-red-700",
  PartiallyFailed: "bg-orange-50 text-orange-700",
  Pending: "bg-amber-50 text-amber-700",
};

export const STATUS_LABELS = {
  PartiallyFailed: "Partially failed",
  Sent: "Sent",
};

export const getValue = (obj, camel, pascal) => obj?.[camel] ?? obj?.[pascal ?? camel.charAt(0).toUpperCase() + camel.slice(1)];

export const formatFileSize = (bytes) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatDateTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const escapeHtml = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const extractPlaceholders = (...texts) => {
  const names = [];
  const seen = new Set();

  texts.forEach((text) => {
    if (!text) return;
    for (const match of String(text).matchAll(PLACEHOLDER_PATTERN)) {
      const key = match[1].toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        names.push(match[1]);
      }
    }
  });

  return names;
};

// Client-side preview only; the server resolves the real email.
export const resolvePlaceholders = (text, values, encode) =>
  String(text ?? "").replace(PLACEHOLDER_PATTERN, (whole, name) => {
    const key = Object.keys(values || {}).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key ? values[key] : "";
    if (!value) return whole;
    return encode ? escapeHtml(value) : value;
  });

export const hasVisibleContent = (html) => {
  if (!html) return false;
  if (/<img/i.test(html)) return true;
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ");
  return text.trim().length > 0;
};

export const sanitizeForDisplay = (html) =>
  DOMPurify.sanitize(html || "", {
    ADD_ATTR: ["target"],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|cid|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  });

// Wraps body HTML into a full document for an <iframe srcDoc> preview.
export const buildPreviewDocument = (bodyHtml) =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>
body{margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2937;background:#fff;}
img{max-width:100%;height:auto;} table{border-collapse:collapse;}
</style></head><body>${sanitizeForDisplay(bodyHtml)}</body></html>`;

// ---------------------------------------------------------------------
// Inline image cache: contentId <-> blob URL
// ---------------------------------------------------------------------

export const createInlineImageCache = () => ({
  byContentId: new Map(), // contentId -> blobUrl
  byBlobUrl: new Map(), // blobUrl -> contentId
  byDataUrl: new Map(), // data: URL already uploaded -> contentId (the editor keeps the data: URL)
});

export const releaseInlineImageCache = (cache) => {
  if (!cache) return;
  cache.byBlobUrl.forEach((_, url) => URL.revokeObjectURL(url));
  cache.byBlobUrl.clear();
  cache.byContentId.clear();
  cache.byDataUrl.clear();
};

const parseHtml = (html) => new DOMParser().parseFromString(`<body>${html || ""}</body>`, "text/html");

// cid: -> blob: (for display / editing)
export const hydrateInlineImages = async (html, token, cache) => {
  if (!html || !/src\s*=\s*["']cid:/i.test(html)) return html || "";

  const doc = parseHtml(html);
  const images = Array.from(doc.querySelectorAll("img[src^='cid:']"));

  await Promise.all(
    images.map(async (img) => {
      const contentId = decodeURIComponent(img.getAttribute("src").slice(4));
      let blobUrl = cache.byContentId.get(contentId);

      if (!blobUrl) {
        try {
          const blob = await fetchAdministrativeEmailFile(token, { contentId });
          blobUrl = URL.createObjectURL(blob);
          cache.byContentId.set(contentId, blobUrl);
          cache.byBlobUrl.set(blobUrl, contentId);
        } catch {
          // Leave cid: in place; the image simply does not show in the editor.
          return;
        }
      }

      img.setAttribute("src", blobUrl);
    })
  );

  return doc.body.innerHTML;
};

const dataUrlToBlob = (dataUrl) => {
  const [header, base64] = dataUrl.split(",");
  const mime = (header.match(/data:([^;]+)/) || [])[1] || "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

// blob:/data: -> cid: (before saving or sending). Uploads new images.
// Returns { html, contentIds }.
export const externalizeInlineImages = async (html, token, cache) => {
  if (!html) return { html: "", contentIds: [] };

  const doc = parseHtml(html);
  const images = Array.from(doc.querySelectorAll("img"));
  const contentIds = new Set();

  for (const img of images) {
    const src = img.getAttribute("src") || "";

    if (src.startsWith("cid:")) {
      contentIds.add(decodeURIComponent(src.slice(4)));
      continue;
    }

    if (src.startsWith("blob:") && cache.byBlobUrl.has(src)) {
      const contentId = cache.byBlobUrl.get(src);
      img.setAttribute("src", `cid:${contentId}`);
      contentIds.add(contentId);
      continue;
    }

    if (src.startsWith("data:image/") && cache.byDataUrl.has(src)) {
      const contentId = cache.byDataUrl.get(src);
      img.setAttribute("src", `cid:${contentId}`);
      contentIds.add(contentId);
      continue;
    }

    if (src.startsWith("data:image/")) {
      const blob = dataUrlToBlob(src);
      const extension = blob.type === "image/png" ? "png" : "jpg";

      if (!["image/png", "image/jpeg", "image/jpg"].includes(blob.type)) {
        throw new Error("Only JPG and PNG images can be inserted into the email.");
      }

      const uploaded = await uploadAdministrativeEmailFile(token, blob, true, null, `image.${extension}`);
      const contentId = getValue(uploaded, "contentId");
      const blobUrl = URL.createObjectURL(blob);

      cache.byContentId.set(contentId, blobUrl);
      cache.byBlobUrl.set(blobUrl, contentId);
      cache.byDataUrl.set(src, contentId);
      img.setAttribute("src", `cid:${contentId}`);
      contentIds.add(contentId);
      continue;
    }

    if (src.startsWith("blob:")) {
      // A blob we do not know cannot be sent; drop it rather than send a broken image.
      img.remove();
    }
  }

  return { html: doc.body.innerHTML, contentIds: Array.from(contentIds) };
};

export const newIdempotencyKey = () =>
  window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });
