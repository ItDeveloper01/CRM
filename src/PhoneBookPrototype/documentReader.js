// PROTOTYPE: reads a document image in the browser with Tesseract.js (open source OCR).
// The image is never uploaded. The OCR library and its English data are fetched from the
// jsDelivr CDN on first use (no npm package added, so package.json is untouched).
import { detectType, parseAadhaar, parseAadhaarBack, parseDrivingLicence, parsePan, parsePassportMrz, parsePassportPage, parseVoterId } from "./documentParsers";

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const MRZ_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<";

let libraryPromise = null;
let workerPromise = null;
let progressListener = null;

function loadLibrary() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!libraryPromise) {
    libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = TESSERACT_URL;
      script.async = true;
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        libraryPromise = null;
        reject(new Error("The document reader could not be loaded. Check the internet connection and try again."));
      };
      document.head.appendChild(script);
    });
  }
  return libraryPromise;
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = loadLibrary()
      .then((T) => T.createWorker("eng", 1, { logger: (m) => progressListener && progressListener(m) }))
      .catch((e) => {
        workerPromise = null;
        throw e;
      });
  }
  return workerPromise;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This file could not be opened as an image."));
    img.src = src;
  });
}

// Grayscale, stretch contrast and upscale small photos.
// cropTop (0-1) skips the top part; keep (0-1) is how much of the height to keep from there.
function prepare(img, cropTop = 0, keep = 1) {
  const sy = Math.floor(img.naturalHeight * cropTop);
  const sw = img.naturalWidth;
  const sh = Math.floor((img.naturalHeight - sy) * keep);
  const scale = Math.min(3, Math.max(1, 1800 / sw));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const range = Math.max(1, max - min);
  for (let i = 0; i < px.length; i += 4) {
    const v = ((px[i] - min) * 255) / range;
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

async function recognize(canvas, params = {}) {
  const worker = await getWorker();
  await worker.setParameters({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "3", ...params });
  const { data } = await worker.recognize(canvas);
  return data.text || "";
}

const checksPassed = (r) => (r.ok ? Object.values(r.checks || {}).filter(Boolean).length : -1);

/**
 * Reads a document image.
 * @param {string} src  image URL (data: or blob:)
 * @param {"auto"|"passport"|"aadhaar"|"pan"} type
 * @param {(percent:number, status:string) => void} onProgress
 * @returns {Promise<{type:string, ok:boolean, reason?:string, fields?:Array, text:string}>}
 */
export async function readDocument(src, type = "auto", onProgress = () => {}) {
  progressListener = (m) => onProgress(Math.round((m.progress || 0) * 100), m.status || "");
  try {
    onProgress(0, "loading reader");
    const img = await loadImage(src);
    const text = await recognize(prepare(img));
    const detected = type === "auto" ? detectType(text) : type;

    let result;
    if (detected === "passport") {
      result = parsePassportMrz(text);
      const allChecked = result.ok && result.checks.numberOk && result.checks.dobOk && result.checks.expiryOk;
      if (!allChecked) {
        // Second pass: only the bottom of the page, only MRZ characters
        onProgress(0, "reading the passport strip again");
        const second = parsePassportMrz(await recognize(prepare(img, 0.6), { tessedit_char_whitelist: MRZ_ALPHABET, tessedit_pageseg_mode: "6" }));
        if (checksPassed(second) >= checksPassed(result)) result = second;
      }
      // Place and date of issue are only printed on the page, not in the strip
      if (result.ok) {
        let page = parsePassportPage(text, result.fields, result.mrz?.[0]);
        if (page.some((f) => !f.value) || page.length < 4) {
          // Third pass: the printed part only (without the strip), read as columns
          onProgress(0, "reading place and date of issue");
          const upper = parsePassportPage(await recognize(prepare(img, 0, 0.72), { tessedit_pageseg_mode: "4" }), result.fields, result.mrz?.[0]);
          const byKey = Object.fromEntries(page.map((f) => [f.key, f]));
          upper.forEach((f) => { if (!byKey[f.key]?.value) byKey[f.key] = f; });
          page = Object.values(byKey);
        }
        result = { ...result, fields: [...result.fields, ...page] };
      }
    } else if (detected === "aadhaar") {
      result = parseAadhaar(text);
    } else if (detected === "pan") {
      result = parsePan(text);
    } else if (detected === "drivingLicence") {
      result = parseDrivingLicence(text);
    } else if (detected === "voterId") {
      result = parseVoterId(text);
    } else {
      result = { ok: false, reason: "Could not tell which document this is. Choose the document type and try again." };
    }
    return { type: detected, text, ...result };
  } finally {
    progressListener = null;
  }
}

// Maps parser output to the form's field keys (the main number is always "number")
export function toFormFields(type, fields = []) {
  const keyMap = { passportNumber: "number", aadhaarNumber: "number", panNumber: "number" };
  const values = {};
  const status = {};
  fields.forEach((f) => {
    const key = keyMap[f.key] || f.key;
    values[key] = f.value || "";
    status[key] = f.value ? (f.confident ? "ok" : "warn") : "warn";
  });
  return { values, status };
}

/**
 * Reads the back side of an Aadhaar card: the address.
 * @returns {Promise<{ok:boolean, reason?:string, fields?:Array, text:string}>}
 */
export async function readAadhaarBack(src, onProgress = () => {}) {
  progressListener = (m) => onProgress(Math.round((m.progress || 0) * 100), m.status || "");
  try {
    onProgress(0, "loading reader");
    const img = await loadImage(src);
    const text = await recognize(prepare(img));
    let result = parseAadhaarBack(text);
    if (!result.ok) {
      // The address block is usually on the left; column mode reads it as one block
      const columns = await recognize(prepare(img), { tessedit_pageseg_mode: "4" });
      result = parseAadhaarBack(columns);
    }
    return { text, ...result };
  } finally {
    progressListener = null;
  }
}
