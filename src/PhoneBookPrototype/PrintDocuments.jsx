// PROTOTYPE: standalone "Print documents" dialog.
// Independent of the Phone Book: any screen (Phone Book, Leads, Bookings, Itinerary) can open it
// with a list of people and their documents. A reason is required and every print is reported
// through onPrinted(entry) so the caller can write it to the audit log.
//
// Props
//   people      [{ id, name, relation }]
//   documents   [{ id, personId, type, fields: { number, dateOfExpiry, ... }, frontImage?, backImage? }]
//   context     text shown at the top, e.g. "Lead #1042 · Dubai, Feb 2027"
//   printedBy   name of the user printing
//   reasons     suggested reasons (the user can also type one)
//   onPrinted   ({ at, by, reason, context, documents: [{ person, type, number }] }) => void
//   onClose     () => void
import React, { useMemo, useState } from "react";
import { AlertTriangle, Printer } from "lucide-react";
import { Button, Field, Input, Modal, Tag } from "./ui";
import { docLabel, docTitle, DOC_FIELDS, expiryState } from "./documentConfig";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function docDetails(doc) {
  const fields = DOC_FIELDS[doc.type] || [];
  return fields
    .filter((f) => doc.fields?.[f.key])
    .map((f) => `${f.label}: ${doc.fields[f.key]}`);
}

function buildPrintHtml({ items, perPage, bothSides, watermark, reason, context, printedBy }) {
  const imageBox = (src, label) =>
    src
      ? `<div class="img"><img src="${esc(src)}" alt="${esc(label)}" /></div>`
      : `<div class="img empty">${esc(label)}<br /><small>No image on file</small></div>`;

  const blocks = items.map(({ doc, person }) => `
    <section class="doc">
      <h2>${esc(person.name)} <span>· ${esc(person.relation)} · ${esc(docTitle(doc))}</span></h2>
      <div class="imgs">${imageBox(doc.frontImage, "Front")}${bothSides && doc.backImage ? imageBox(doc.backImage, "Back") : ""}${bothSides ? (doc.pages || []).map((p) => imageBox(p.image, p.label)).join("") : ""}</div>
      <p class="details">${docDetails(doc).map(esc).join(" &nbsp;·&nbsp; ")}</p>
      ${watermark ? `<div class="wm">${esc(watermark)}</div>` : ""}
    </section>`);

  const pages = [];
  for (let i = 0; i < blocks.length; i += perPage) pages.push(blocks.slice(i, i + perPage).join(""));
  const stamp = new Date().toLocaleString("en-IN");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Documents</title><style>
    @page { size: A4; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #111; margin: 0; }
    .page { page-break-after: always; display: flex; flex-direction: column; gap: 8mm; }
    .page:last-child { page-break-after: auto; }
    .doc { position: relative; border: 1px solid #ccc; border-radius: 4px; padding: 4mm; }
    h2 { font-size: 13px; margin: 0 0 3mm; } h2 span { font-weight: normal; color: #444; }
    .imgs { display: flex; gap: 4mm; }
    .img { flex: 1; height: ${perPage === 1 ? "105mm" : "72mm"}; display: flex; align-items: center; justify-content: center; border: 1px solid #ddd; overflow: hidden; }
    .img img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .img.empty { color: #888; font-size: 12px; text-align: center; background: #f6f6f6; }
    .details { font-size: 11px; margin: 3mm 0 0; }
    .wm { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: bold; color: rgba(200,0,0,.22); transform: rotate(-18deg); pointer-events: none; }
    footer { font-size: 9px; color: #666; margin-top: 2mm; }
  </style></head><body>
    ${pages.map((p) => `<div class="page">${p}<footer>Printed by ${esc(printedBy)} on ${esc(stamp)} · Reason: ${esc(reason)}${context ? " · " + esc(context) : ""}</footer></div>`).join("")}
    <script>window.onload = function () { window.focus(); window.print(); };</script>
  </body></html>`;
}

export default function PrintDocuments({
  people = [],
  documents = [],
  context = "",
  printedBy = "You",
  reasons = [],
  onPrinted = () => {},
  onClose = () => {},
}) {
  const [selected, setSelected] = useState(() => new Set(documents.map((d) => d.id)));
  const [reason, setReason] = useState("");
  const [perPage, setPerPage] = useState(2);
  const [bothSides, setBothSides] = useState(true);
  const [watermarkOn, setWatermarkOn] = useState(false);
  const [watermark, setWatermark] = useState("Copy for visa use only");
  const [error, setError] = useState("");

  const byPerson = useMemo(
    () => people.map((p) => ({ person: p, docs: documents.filter((d) => d.personId === p.id) })).filter((g) => g.docs.length),
    [people, documents],
  );
  const items = useMemo(
    () => byPerson.flatMap(({ person, docs }) => docs.filter((d) => selected.has(d.id)).map((doc) => ({ doc, person }))),
    [byPerson, selected],
  );
  const expiring = items.filter(({ doc }) => expiryState(doc));
  const pages = Math.ceil(items.length / perPage);

  const toggle = (id) =>
    setSelected((cur) => {
      const next = new Set(cur);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const togglePerson = (docs, on) =>
    setSelected((cur) => {
      const next = new Set(cur);
      docs.forEach((d) => (on ? next.add(d.id) : next.delete(d.id)));
      return next;
    });

  const print = () => {
    if (!items.length) return setError("Select at least one document.");
    if (!reason.trim()) return setError("Enter the reason for printing. It is saved in the audit log.");
    setError("");
    const win = window.open("", "_blank", "width=900,height=1000");
    if (!win) return setError("The print window was blocked. Allow pop-ups for this site and try again.");
    win.document.open();
    win.document.write(
      buildPrintHtml({ items, perPage, bothSides, watermark: watermarkOn ? watermark : "", reason: reason.trim(), context, printedBy }),
    );
    win.document.close();
    onPrinted({
      at: new Date().toISOString(),
      by: printedBy,
      reason: reason.trim(),
      context,
      documents: items.map(({ doc, person }) => ({ person: person.name, type: docTitle(doc), number: doc.fields?.number || "" })),
    });
  };

  return (
    <Modal
      title="Print documents"
      subtitle={context ? `Opened from: ${context}` : undefined}
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <>
          {error && <span role="alert" className="mr-auto text-sm text-red-600">{error}</span>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={print}>
            <Printer size={15} /> Print {items.length} document{items.length === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-600">People and documents</p>
          {byPerson.length === 0 && <p className="text-sm text-slate-500">No documents on file for these people.</p>}
          <div className="space-y-2">
            {byPerson.map(({ person, docs }) => {
              const all = docs.every((d) => selected.has(d.id));
              return (
                <div key={person.id} className="rounded-lg border border-slate-200 p-2">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <input type="checkbox" checked={all} onChange={(e) => togglePerson(docs, e.target.checked)} />
                    {person.name} <span className="font-normal text-slate-500">· {person.relation}</span>
                  </label>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 pl-6">
                    {docs.map((d) => (
                      <label key={d.id} className="flex items-center gap-1.5 text-sm text-slate-700">
                        <input type="checkbox" checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
                        {docTitle(d)}
                        {expiryState(d) && <Tag tone={expiryState(d) === "expired" ? "bad" : "warn"}>{expiryState(d)}</Tag>}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <Field label="Reason for printing *" hint="Pick one or type your own. Saved in the audit log.">
            <Input list="print-reasons" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Visa for Dubai booking" />
            <datalist id="print-reasons">
              {reasons.map((r) => <option key={r} value={r} />)}
            </datalist>
          </Field>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Layout</p>
            <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 text-sm">
              {[2, 1].map((n) => (
                <button key={n} type="button" onClick={() => setPerPage(n)} className={`px-3 py-1 ${perPage === n ? "bg-blue-50 font-semibold text-blue-700" : "bg-white text-slate-600"}`}>
                  {n} per page
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={bothSides} onChange={(e) => setBothSides(e.target.checked)} /> Front and back together
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={watermarkOn} onChange={(e) => setWatermarkOn(e.target.checked)} /> Add a watermark
          </label>
          {watermarkOn && <Input value={watermark} onChange={(e) => setWatermark(e.target.value)} />}
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">Before printing</p>
            <p className="mt-1">{items.length} document(s) · {pages} A4 page(s)</p>
            {expiring.map(({ doc, person }) => (
              <p key={doc.id} className="mt-1 flex items-center gap-1 text-amber-700">
                <AlertTriangle size={13} /> {person.name}'s {docTitle(doc).toLowerCase()} {expiryState(doc) === "expired" ? "has expired" : "expires within 6 months"}
              </p>
            ))}
            <p className="mt-1">Logged: {printedBy}, date and time, reason and the documents.</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
