// PROTOTYPE: add documents for anyone in the family. Several documents can be filled in
// (one tab per type, each with its own images and fields) and saved together.
// Upload and auto-read (OCR in the browser) or enter by hand; numbers are checked either way.
import React, { useState } from "react";
import { AlertTriangle, Baby, BookOpen, Camera, Car, CheckCircle2, CreditCard, FilePlus2, FileText, Fingerprint, Loader2, Lock, Plus, ScanLine, Upload, Vote, X } from "lucide-react";
import { Button, Field, Input, Modal, Select, Tag, fullName } from "./ui";
import { DOC_FIELDS, DOC_TYPES, docLabel, docType, parseDmy } from "./documentConfig";
import { isMaskedAadhaar, isValidAadhaar, isValidDrivingLicence, isValidPan, isValidVoterId } from "./documentParsers";
import { readAadhaarBack, readDocument, toFormFields } from "./documentReader";

export const NEW_MEMBER = "__new_member__";

function checkNumber(type, value, nationality) {
  const v = String(value || "").trim();
  if (!v) return { status: "", error: "" };
  if (type === "aadhaar") {
    if (isMaskedAadhaar(v)) return { status: "warn", error: "", masked: true };
    return isValidAadhaar(v)
      ? { status: "ok", error: "" }
      : { status: "bad", error: "Not a valid Aadhaar number (12 digits, check digit does not match). For a masked Aadhaar type XXXX XXXX and the last 4 digits." };
  }
  if (type === "pan") {
    return isValidPan(v.toUpperCase())
      ? { status: "ok", error: "" }
      : { status: "bad", error: "Not a valid PAN (format ABCDE1234F)." };
  }
  if (type === "passport") {
    const indian = !nationality || /^(IND|INDIA|INDIAN)$/i.test(nationality.trim());
    const ok = indian ? /^[A-Z][0-9]{7}$/.test(v.toUpperCase()) : /^[A-Z0-9]{6,9}$/.test(v.toUpperCase());
    return ok ? { status: "", error: "" } : { status: "bad", error: indian ? "Indian passport numbers are 1 letter and 7 digits, e.g. Z1234567." : "Enter a valid passport number." };
  }
  // Format checks only (no check digit): a different format is allowed but shown amber
  if (type === "drivingLicence") return { status: isValidDrivingLicence(v) ? "" : "warn", error: "" };
  if (type === "voterId") return { status: isValidVoterId(v) ? "" : "warn", error: "" };
  return { status: "", error: "" };
}

const readFile = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("This file could not be read."));
    r.readAsDataURL(file);
  });

const blankDraft = () => ({ front: null, back: null, pages: [], values: {}, status: {}, errors: {}, message: null });
const hasContent = (d) => Boolean(d && (d.front || d.back || d.pages?.length || Object.values(d.values).some((v) => String(v || "").trim())));

// Drafts are keyed by "entry": the type ("passport"), or "photo#2" for types a person can have several of
const typeOf = (entry) => String(entry || "").split("#")[0];
const entryNo = (entry) => Number(String(entry).split("#")[1] || 1);
const sideLabels = (type) => {
  const [front = "Front side", back = "Back side"] = docType(type).sides || [];
  return { front, back };
};

// Checks one draft; returns { errors, doc } (doc is null when there are errors)
function validateDraft(entry, draft, personId) {
  const type = typeOf(entry);
  const fields = DOC_FIELDS[type] || [];
  const { values } = draft;
  const errors = {};
  const numberField = fields.find((f) => f.number);
  if (numberField) {
    const n = String(values.number || "").trim();
    if (!n) errors.number = `Enter the ${numberField.label.toLowerCase()}.`;
    else {
      const c = checkNumber(type, n, values.nationality);
      if (c.error) errors.number = c.error;
    }
  }
  fields.filter((f) => f.required && !String(values[f.key] || "").trim()).forEach((f) => { errors[f.key] = `Enter the ${f.label.toLowerCase()}.`; });
  if (type === "photo" && !draft.front) errors.front = "Upload the photo.";
  if (type === "other" && !draft.front && !draft.pages?.length) errors.front = "Upload the document.";
  fields.filter((f) => f.placeholder === "dd-mm-yyyy").forEach((f) => {
    if (values[f.key] && !parseDmy(values[f.key])) errors[f.key] = "Use dd-mm-yyyy.";
  });
  if (Object.keys(errors).length) return { errors, doc: null };
  const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  if (type === "pan" && clean.number) clean.number = clean.number.toUpperCase();
  if (type === "passport" && clean.number) clean.number = clean.number.toUpperCase();
  if (type === "aadhaar" && clean.number) {
    if (isMaskedAadhaar(clean.number)) {
      clean.number = `XXXX XXXX ${clean.number.replace(/\D/g, "")}`;
      clean.masked = "yes";
    } else clean.number = clean.number.replace(/\s/g, "").replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3");
  }
  if (["drivingLicence", "voterId"].includes(type) && clean.number) clean.number = clean.number.toUpperCase();
  return {
    errors: {},
    doc: {
      id: `d-${Date.now()}-${entry.replace("#", "-")}`, personId, type, fields: clean,
      frontImage: draft.front?.src || "", backImage: draft.back?.src || "",
      pages: (draft.pages || []).map((p) => ({ label: p.label, image: p.src })),
      source: draft.source || "manual",
    },
  };
}

const TYPE_ICONS = { passport: BookOpen, aadhaar: Fingerprint, pan: CreditCard, photo: Camera, birthCertificate: Baby, drivingLicence: Car, voterId: Vote, other: FilePlus2 };

// Used when the component sits inside another form (inline): same layout, no pop-up.
// Enter in a field must not submit that outer form.
function InlineShell({ title, subtitle, footer, children }) {
  return (
    <section
      className="rounded-xl border border-slate-200 bg-white"
      onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); }}
    >
      <header className="border-b border-slate-100 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </header>
      <div className="p-4">{children}</div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-4 py-3">{footer}</footer>
    </section>
  );
}

/**
 * Add one or more documents for a person. Reusable (Phone Book, Lead generation, ...).
 *
 * people          [{ id, firstName, lastName, relation }] (one person: no picker is shown)
 * initialPersonId id to preselect
 * docTypes        which document types to offer, e.g. ["passport", "aadhaar"] (default: all)
 * initialType     the tab to open first
 * initialDrafts   drafts to restore (e.g. after "+ New family member")
 * replaceId       id of the document being replaced (from "Replace"); saved docs of that type carry replacesId
 * existingTypes   (personId) => types already on file (shown as "On file")
 * inline          true: render inside the page instead of a pop-up (e.g. in a lead form)
 * title, subtitle heading text
 * onSave(docs[])  each doc: { id, personId, type, fields, frontImage, backImage, pages: [{ label, image }], source }
 *                 Photo and Other document can be added several times (one entry each).
 * onNewMember     optional; adds "+ New family member" to the picker: ({ type, drafts, personId }) => void.
 *                 Pass drafts back as initialDrafts afterwards (also on cancel) so nothing is lost.
 * onClose         Cancel
 */
export default function AddDocumentDialog({
  people = [], initialPersonId = "", docTypes, initialType, initialDrafts, replaceId, existingTypes = () => [],
  inline = false, title = "Add documents", subtitle = "Fill in one or more documents, then save them together.",
  onSave, onNewMember, onClose,
}) {
  const types = DOC_TYPES.filter((d) => !docTypes || docTypes.includes(d.key));
  const singlePerson = people.length === 1 && !onNewMember;
  const [personId, setPersonId] = useState(initialPersonId || (singlePerson ? people[0].id : ""));
  const firstEntry = (t) => (docType(t).multiple ? `${t}#1` : t);
  const [entry, setEntry] = useState(firstEntry(types.some((d) => d.key === initialType) ? initialType : types[0]?.key));
  const type = typeOf(entry);
  const entriesOf = (t) => {
    if (!docType(t).multiple) return [t];
    const keys = Object.keys(drafts).filter((k) => typeOf(k) === t).sort((a, b) => entryNo(a) - entryNo(b));
    return keys.length ? keys : [`${t}#1`];
  };
  const setType = (t) => setEntry(entriesOf(t)[0]);
  const addEntry = (t) => {
    const next = `${t}#${Math.max(0, ...entriesOf(t).map(entryNo)) + 1}`;
    setDrafts((all) => ({ ...all, [next]: blankDraft() }));
    setEntry(next);
  };
  const [mode, setMode] = useState("auto");
  const [drafts, setDrafts] = useState(() => initialDrafts || {});
  const [reading, setReading] = useState(null); // { type, side, pct, label }
  const [personError, setPersonError] = useState("");
  const [saveError, setSaveError] = useState("");

  const draft = drafts[entry] || blankDraft();
  const { values, status, errors, message } = draft;
  const fields = DOC_FIELDS[type] || [];
  const canRead = Boolean(docType(type).readable);
  const sides = sideLabels(type);
  const onFile = existingTypes(personId);

  // All changes go to the draft of one document type
  const updateDraft = (t, fn) => setDrafts((all) => {
    const current = all[t] || blankDraft();
    return { ...all, [t]: { ...current, ...fn(current) } };
  });

  const setValue = (key, value) => updateDraft(entry, (d) => ({
    values: { ...d.values, [key]: value },
    // A field the user edits is no longer "read by the machine"
    status: { ...d.status, [key]: key === "number" ? checkNumber(type, value, d.values.nationality).status : "" },
    errors: { ...d.errors, [key]: "" },
  }));

  const progress = (t, side) => (pct, label) => setReading({ type: t, side, pct, label: label === "recognizing text" ? "Reading the document" : label });

  const runRead = async (t, src) => {
    setReading({ type: t, side: "front", pct: 0, label: "Loading the document reader" });
    updateDraft(t, () => ({ message: null }));
    try {
      const result = await readDocument(src, typeOf(t), progress(t, "front"));
      if (!result.ok) {
        updateDraft(t, () => ({ message: { tone: "warn", text: `${result.reason} You can type the details instead.` } }));
        return;
      }
      const { values: read, status: readStatus } = toFormFields(typeOf(t), result.fields);
      const readKeys = Object.keys(read).filter((k) => read[k]);
      const numberOk = readStatus.number === "ok";
      updateDraft(t, (d) => ({
        values: { ...d.values, ...Object.fromEntries(readKeys.map((k) => [k, read[k]])) },
        status: { ...d.status, ...readStatus },
        // Errors from earlier manual entry belong to the old values: clear them for every field just filled
        errors: { ...d.errors, ...Object.fromEntries(readKeys.map((k) => [k, ""])) },
        source: "auto-read",
        message: {
          tone: numberOk ? "ok" : "warn",
          text: result.masked
            ? `Filled ${readKeys.length} field(s). This is a masked Aadhaar: only the last 4 digits are printed. It is saved as masked; ask for the full Aadhaar if a visa needs it.`
            : `Filled ${readKeys.length} field(s) from the image. ${numberOk ? "The number is confirmed by its check digit." : "Check the number carefully."} Check every field before saving.`,
        },
      }));
    } catch (e) {
      updateDraft(t, () => ({ message: { tone: "bad", text: e.message || "Reading failed. Type the details instead." } }));
    } finally {
      setReading(null);
    }
  };

  const runReadBack = async (src) => {
    setReading({ type: "aadhaar", side: "back", pct: 0, label: "Reading the address" });
    try {
      const result = await readAadhaarBack(src, progress("aadhaar", "back"));
      updateDraft("aadhaar", (d) => (result.ok
        ? {
          values: { ...d.values, address: result.fields[0].value },
          status: { ...d.status, address: "warn" },
          errors: { ...d.errors, address: "" },
          message: { tone: d.message?.tone || "warn", text: `${d.message ? `${d.message.text} ` : ""}Address read from the back side: please check it.` },
        }
        : { message: { tone: "warn", text: `${result.reason} You can type the address instead.` } }));
    } catch (e) {
      updateDraft("aadhaar", () => ({ message: { tone: "bad", text: e.message || "Reading the back side failed." } }));
    } finally {
      setReading(null);
    }
  };

  const chooseFile = async (side, file) => {
    if (!file) return;
    const t = entry;
    if (!file.type.startsWith("image/")) {
      updateDraft(t, () => ({ message: { tone: "bad", text: "Choose a JPG or PNG image. (PDF reading comes later.)" } }));
      return;
    }
    const src = await readFile(file);
    updateDraft(t, (d) => ({ [side]: { src, name: file.name }, errors: { ...d.errors, front: "" } }));
    if (mode !== "auto" || !canRead) return;
    if (side === "front") runRead(t, src);
    else if (typeOf(t) === "aadhaar") runReadBack(src);
  };

  const readAgain = async () => {
    if (draft.front) await runRead(entry, draft.front.src);
    if (type === "aadhaar" && draft.back) await runReadBack(draft.back.src);
  };

  const removeImage = (side) => updateDraft(entry, () => ({ [side]: null }));
  // Removes one entry (e.g. one of several photos) and moves to a remaining one of the same type
  const discard = (e) => {
    const t = typeOf(e);
    const rest = Object.keys(drafts).filter((k) => k !== e && typeOf(k) === t).sort((a, b) => entryNo(a) - entryNo(b));
    setDrafts((all) => { const next = { ...all }; delete next[e]; return next; });
    if (docType(t).multiple) setEntry(rest[0] || firstEntry(t));
  };

  // Extra pages (passport cover, inner left page, visa pages, more pages of any document)
  const pageNames = docType(type).pages || ["Next page", "Other page"];
  const [pageName, setPageName] = useState("");
  const addPage = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      updateDraft(entry, () => ({ message: { tone: "bad", text: "Choose a JPG or PNG image." } }));
      return;
    }
    const src = await readFile(file);
    const label = pageName || pageNames[0];
    updateDraft(entry, (d) => {
      const same = (d.pages || []).filter((p) => p.label.startsWith(label)).length;
      return { pages: [...(d.pages || []), { label: same ? `${label} ${same + 1}` : label, src, name: file.name }], errors: { ...d.errors, front: "" } };
    });
  };
  const removePage = (i) => updateDraft(entry, (d) => ({ pages: d.pages.filter((_, j) => j !== i) }));

  const entryLabel = (e) => {
    const t = typeOf(e);
    const d = drafts[e];
    if (!docType(t).multiple) return docLabel(t);
    const named = t === "other" ? d?.values?.name : d?.values?.size;
    return named || `${docLabel(t)} ${entryNo(e)}`;
  };
  const filledEntries = Object.keys(drafts).filter((e) => types.some((d) => d.key === typeOf(e)) && hasContent(drafts[e]));
  const filledTypes = filledEntries; // kept for the messages below

  const saveAll = () => {
    setSaveError("");
    if (!personId) {
      setPersonError("Choose whose documents these are.");
      return;
    }
    if (!filledTypes.length) {
      setSaveError("Fill in at least one document.");
      return;
    }
    const results = filledEntries.map((t) => ({ t, ...validateDraft(t, drafts[t], personId) }));
    const bad = results.filter((r) => !r.doc);
    if (bad.length) {
      setDrafts((all) => ({ ...all, ...Object.fromEntries(bad.map((r) => [r.t, { ...all[r.t], errors: r.errors }])) }));
      setEntry(bad[0].t);
      setSaveError(`Please correct: ${bad.map((r) => entryLabel(r.t)).join(", ")}. Nothing was saved yet.`);
      return;
    }
    const replaced = replaceId ? results.find((r) => r.doc.type === initialType) : null;
    onSave(results.map((r) => (r === replaced ? { ...r.doc, replacesId: replaceId } : r.doc)));
  };

  const imageSlot = (side) => {
    const img = draft[side];
    if (!sides[side]) return null;
    return (
      <div className="relative">
        <label className={`flex h-28 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border-2 border-dashed text-xs ${img ? "border-slate-300" : "border-slate-300 bg-slate-50 text-slate-500 hover:border-blue-400"}`}>
          {img ? <img src={img.src} alt={`${docLabel(type)} ${side} side`} className="h-full w-full object-contain" /> : (<><Upload size={16} /> {sides[side]}</>)}
          <input type="file" accept="image/*" capture="environment" className="hidden" aria-label={`${docLabel(type)} ${side} side`} onChange={(e) => { chooseFile(side, e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {img && (
          <button type="button" onClick={() => removeImage(side)} aria-label={`Remove ${side} image`} className="absolute right-1 top-1 rounded-full bg-white/90 p-0.5 text-slate-600 shadow hover:text-red-600"><X size={14} /></button>
        )}
      </div>
    );
  };

  const busy = Boolean(reading);
  const unsaved = filledEntries.length;
  const close = () => {
    if (unsaved && !window.confirm(`${unsaved} document(s) are filled in but not saved. Close and lose them?`)) return;
    onClose();
  };
  const person = people.find((p) => p.id === personId);

  const Shell = inline ? InlineShell : Modal;

  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={close}
      width="max-w-3xl"
      footer={
        <>
          {saveError ? (
            <span role="alert" className="mr-auto flex items-center gap-1 text-xs text-red-600"><AlertTriangle size={13} /> {saveError}</span>
          ) : (
            filledEntries.some((t) => !drafts[t].front && !drafts[t].pages?.length) && (
              <span className="mr-auto flex items-center gap-1 text-xs text-amber-700"><AlertTriangle size={13} /> A document without an image can be saved, but not printed.</span>
            )
          )}
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={saveAll} disabled={busy}>
            {filledEntries.length > 1 ? `Save ${filledEntries.length} documents` : "Save document"}
          </Button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        {singlePerson ? (
          <p className="text-sm text-slate-700">For <span className="font-semibold text-slate-900">{fullName(people[0])}</span></p>
        ) : (
        <Field label="Whose documents? *" error={personError} className="min-w-[14rem]">
          <Select
            value={personId}
            onChange={(e) => {
              // What is filled in so far is kept and comes back after the new member is added (or cancelled)
              if (e.target.value === NEW_MEMBER) onNewMember?.({ type, drafts, personId });
              else { setPersonId(e.target.value); setPersonError(""); }
            }}
          >
            <option value="">Select person</option>
            {people.map((p) => <option key={p.id} value={p.id}>{fullName(p)} ({p.relation})</option>)}
            {onNewMember && <option value={NEW_MEMBER}>+ New family member…</option>}
          </Select>
        </Field>
        )}
        <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 text-sm">
          {[["auto", "Upload and auto-read"], ["manual", "Enter manually"]].map(([key, label]) => (
            <button key={key} type="button" onClick={() => setMode(key)} className={`flex items-center gap-1 px-3 py-1.5 ${mode === key ? "bg-blue-50 font-semibold text-blue-700" : "bg-white text-slate-600"}`}>
              {key === "auto" && <ScanLine size={14} />} {label}
            </button>
          ))}
        </div>
      </div>

      <div role="tablist" aria-label="Document type" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {types.map((d) => {
          const own = Object.keys(drafts).filter((e) => typeOf(e) === d.key);
          const filledCount = own.filter((e) => hasContent(drafts[e])).length;
          const filled = filledCount > 0;
          const hasErrors = own.some((e) => Object.values(drafts[e]?.errors || {}).some(Boolean));
          const selected = type === d.key;
          const Icon = TYPE_ICONS[d.key] || FileText;
          const state = hasErrors ? "Needs correction" : filled ? (filledCount > 1 ? `${filledCount} ready` : "Ready to save") : onFile.includes(d.key) ? "On file" : "Not added";
          const look = selected
            ? "border-blue-600 bg-blue-600 text-white shadow"
            : hasErrors ? "border-red-400 bg-red-50 text-slate-800"
              : filled ? "border-green-500 bg-green-50 text-slate-800"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50";
          return (
            <button
              key={d.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setType(d.key)}
              className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition ${look}`}
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-white/20" : "bg-slate-100"}`}>
                <Icon size={18} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{d.label}</span>
                <span className={`flex items-center gap-1 text-[11px] ${selected ? "text-blue-100" : hasErrors ? "text-red-700" : filled ? "text-green-700" : "text-slate-500"}`}>
                  {hasErrors ? <AlertTriangle size={11} /> : filled ? <CheckCircle2 size={11} /> : null}
                  {state}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {docType(type).multiple && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5" aria-label={`${docLabel(type)} entries`}>
          {entriesOf(type).map((e) => (
            <span key={e} className={`inline-flex items-center rounded-full border text-xs ${e === entry ? "border-blue-600 bg-blue-50 font-semibold text-blue-700" : "border-slate-300 text-slate-600"}`}>
              <button type="button" onClick={() => setEntry(e)} aria-pressed={e === entry} className="py-1 pl-3 pr-1.5">{entryLabel(e)}</button>
              {(drafts[e] || entriesOf(type).length > 1) && (
                <button type="button" onClick={() => discard(e)} aria-label={`Remove ${entryLabel(e)}`} title="Remove" className="rounded-full p-1 pr-2 text-slate-400 hover:text-red-600"><X size={12} /></button>
              )}
            </span>
          ))}
          <button type="button" onClick={() => addEntry(type)} className="flex items-center gap-1 rounded-full border border-dashed border-blue-400 px-3 py-1 text-xs text-blue-700 hover:bg-blue-50">
            <Plus size={12} /> {type === "photo" ? "Add another photo" : "Add another document"}
          </button>
          <span className="text-[11px] text-slate-400">{type === "photo" ? "Countries ask for different sizes: add one photo per size." : "Any document a case needs: name it below."}</span>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-[13rem_1fr]">
        <div className="space-y-3">
          <div className={`grid gap-2 ${sides.back ? "grid-cols-2" : "grid-cols-1"}`}>
            {imageSlot("front")}
            {imageSlot("back")}
          </div>
          {errors.front && <p className="text-xs text-red-600">{errors.front}</p>}
          {type !== "photo" && (
            <div className="space-y-1.5">
              {(draft.pages || []).map((p, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border border-slate-200 p-1">
                  <img src={p.src} alt={p.label} className="h-9 w-12 rounded object-cover" />
                  <span className="min-w-0 flex-1 truncate text-xs text-slate-700">{p.label}</span>
                  <button type="button" onClick={() => removePage(i)} aria-label={`Remove ${p.label}`} className="p-0.5 text-slate-400 hover:text-red-600"><X size={14} /></button>
                </div>
              ))}
              <div className="flex gap-1">
                <select value={pageName || pageNames[0]} onChange={(e) => setPageName(e.target.value)} aria-label="Page name" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-xs">
                  {pageNames.map((n) => <option key={n}>{n}</option>)}
                </select>
                <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-blue-400 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50">
                  <Plus size={12} /> Add page
                  <input type="file" accept="image/*" capture="environment" className="hidden" aria-label="Add page" onChange={(e) => { addPage(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
              {type === "passport" && <p className="text-[11px] text-slate-400">Some countries also ask for the cover, the inner left page or the visa pages.</p>}
            </div>
          )}
          <p className="text-[11px] text-slate-400">JPG or PNG. On a phone this opens the camera.{type === "aadhaar" && mode === "auto" && " The back side is read for the address. A masked Aadhaar (XXXX XXXX 1234) is accepted."}</p>
          {mode === "auto" && canRead && (draft.front || draft.back) && !busy && (
            <Button variant="ghost" onClick={readAgain}><ScanLine size={14} /> Read again</Button>
          )}
          {hasContent(drafts[type]) && !busy && (
            <Button variant="ghost" onClick={() => discard(entry)} className="text-red-600">Clear this {docLabel(type).toLowerCase()}</Button>
          )}
          <span className="flex items-start gap-1 text-[11px] text-slate-500"><Lock size={12} className="mt-0.5 shrink-0" /> Read inside this browser. The image is not sent anywhere.</span>
        </div>

        <div>
          {reading && reading.type === entry && (
            <div className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
              <div className="flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> {reading.label}… {reading.pct ? `${reading.pct}%` : ""}</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-blue-100"><div className="h-full bg-blue-600 transition-all" style={{ width: `${reading.pct}%` }} /></div>
            </div>
          )}
          {reading && reading.type !== entry && (
            <div className="mb-3 rounded-lg bg-blue-50 p-2 text-xs text-blue-800">Still reading the {docLabel(typeOf(reading.type)).toLowerCase()}…</div>
          )}
          {message && (
            <div className={`mb-3 rounded-lg p-2.5 text-xs ${message.tone === "ok" ? "bg-green-50 text-green-800" : message.tone === "bad" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{message.text}</div>
          )}
          {mode === "auto" && canRead && !draft.front && !(reading && reading.type === entry) && (
            <div className="mb-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
              Upload the front side and the fields below fill in automatically.
              {type === "passport" && " Make sure the 2-line strip at the bottom of the photo page is visible and sharp."}
              {type === "aadhaar" && " Upload the back side too: the address is read from it."}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((f) => (
              <Field key={f.key} label={`${f.label}${f.number || f.required ? " *" : ""}`} error={errors[f.key]} className={f.wide ? "sm:col-span-2" : ""}>
                {f.options && (
                  <datalist id={`opts-${type}-${f.key}`}>{f.options.map((o) => <option key={o} value={o} />)}</datalist>
                )}
                <Input
                  list={f.options ? `opts-${type}-${f.key}` : undefined}
                  value={values[f.key] || ""}
                  status={errors[f.key] ? "bad" : status[f.key]}
                  placeholder={f.placeholder || ""}
                  onChange={(e) => setValue(f.key, e.target.value)}
                  onBlur={() => f.number && updateDraft(entry, (d) => ({ errors: { ...d.errors, number: checkNumber(type, d.values.number, d.values.nationality).error } }))}
                />
              </Field>
            ))}
          </div>
          {type === "aadhaar" && isMaskedAadhaar(values.number) && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Masked Aadhaar: only the last 4 digits are kept. Some visas need the full number: ask for it if so.</p>
          )}
          <p className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-500">
            <Tag tone="ok">Green</Tag> read and confirmed by a check digit
            <Tag tone="warn">Amber</Tag> read, please check
            <Tag tone="bad">Red</Tag> not valid
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {entryLabel(entry)} for {fullName(person) || "…"}
            {onFile.includes(type) && !docType(type).multiple && " · saving replaces the one on file"}
            {filledEntries.length > 0 && ` · ready to save: ${filledEntries.map(entryLabel).join(", ")}`}
          </p>
        </div>
      </div>
    </Shell>
  );
}
