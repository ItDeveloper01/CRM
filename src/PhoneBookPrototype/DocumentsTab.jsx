// PROTOTYPE: Documents tab as tiles. One tile per family member; inside it one small tile per
// document: green when added, amber when expiring, red when expired, dashed "+" when missing,
// faded when not needed (PAN for children). Optional documents (driving licence, voter ID, other)
// and extra photos show once added; "+ More" adds them. Click a filled tile to view / print /
// replace it, a dashed tile to add that document for that person.
import React, { useState } from "react";
import { Eye, EyeOff, Image as ImageIcon, Mail, Plus, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Button, Modal, fullName, initials } from "./ui";
import { DOC_FIELDS, DOC_TYPES, ageOn, docLabel, docTitle, docType, expiryState, maskNumber, requiredDocs } from "./documentConfig";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const expiryText = (dmy) => {
  const [, m, y] = String(dmy || "").split("-");
  return m && y ? `${MONTHS[Number(m) - 1]} ${y}` : "";
};

function DocumentViewer({ doc, person, onClose, onPrint, onReplace, onRemove }) {
  const [show, setShow] = useState(false);
  const fields = (DOC_FIELDS[doc.type] || []).filter((f) => doc.fields?.[f.key]);
  return (
    <Modal
      title={`${docTitle(doc)} · ${fullName(person)}`}
      subtitle={`${person.relation} · added ${doc.addedOn || "today"}${doc.source === "auto-read" ? " · read automatically" : doc.source === "manual" ? " · entered manually" : ""}`}
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <>
          <Button variant="ghost" onClick={onRemove} className="mr-auto text-red-600"><Trash2 size={14} /> Remove</Button>
          <Button onClick={onReplace}><RefreshCw size={14} /> Replace</Button>
          <Button variant="primary" onClick={onPrint}><Printer size={14} /> Print</Button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="grid grid-cols-2 gap-2 self-start">
          {[
            [(docType(doc.type).sides || [])[0] || "Front", doc.frontImage, "Front side"],
            ...((docType(doc.type).sides || [, "Back"])[1] ? [[(docType(doc.type).sides || [])[1] || "Back", doc.backImage, "Back side"]] : []),
            ...(doc.pages || []).map((p) => [p.label, p.image, p.label]),
          ].map(([label, src, alt]) => (
            <figure key={alt} className="m-0">
              <div className="flex h-44 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
                {src ? <img src={src} alt={alt} className="h-full w-full object-contain" /> : `${label}: no image`}
              </div>
              <figcaption className="mt-0.5 text-[11px] text-slate-500">{label}</figcaption>
            </figure>
          ))}
        </div>
        <dl className="space-y-1.5 text-sm">
          {fields.map((f) => (
            <div key={f.key}>
              <dt className="text-xs text-slate-500">{f.label}</dt>
              <dd className="flex items-center gap-1.5 font-medium text-slate-900">
                {f.number && !show ? maskNumber(doc.type, doc.fields[f.key]) : doc.fields[f.key]}
                {f.number && doc.fields.masked && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-normal text-amber-800">masked Aadhaar</span>}
                {f.number && (
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide number" : "Show full number"} className="text-slate-400 hover:text-slate-700">
                    {show ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}

function DocTile({ type, doc, requested, needed, onOpen, onAdd }) {
  const label = doc ? docTitle(doc) : docLabel(type);
  if (doc) {
    const exp = expiryState(doc);
    const tone = exp === "expired" ? "border-red-400 bg-red-50" : exp === "expiring" ? "border-amber-400 bg-amber-50" : "border-green-500 bg-green-50/40";
    const note = exp === "expired" ? `Expired ${expiryText(doc.fields.dateOfExpiry)}`
      : exp === "expiring" ? `⚠ expires ${expiryText(doc.fields.dateOfExpiry)}`
        : doc.fields?.masked ? "✓ masked" : doc.fields?.dateOfExpiry ? `✓ to ${doc.fields.dateOfExpiry.slice(-4)}` : "✓";
    return (
      <button type="button" onClick={onOpen} aria-label={`Open ${label}`} title={label} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs hover:shadow ${tone}`}>
        {doc.frontImage
          ? <img src={doc.frontImage} alt="" className="h-9 w-14 rounded border border-slate-200 bg-white object-cover" />
          : <span className="flex h-9 w-14 items-center justify-center rounded border border-slate-200 bg-white text-slate-400"><ImageIcon size={14} /></span>}
        <span className="w-full truncate font-medium text-slate-800">{label}</span>
        <span className={`text-[10px] ${exp === "expired" ? "text-red-700" : exp === "expiring" || doc.fields?.masked ? "text-amber-800" : "text-green-700"}`}>{note}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onAdd}
      aria-label={`Add ${label}`}
      className={`flex flex-col items-center gap-1 rounded-lg border border-dashed p-2 text-center text-xs hover:border-blue-400 hover:bg-blue-50 ${needed ? "border-slate-300 text-blue-700" : "border-slate-200 text-slate-400 opacity-60"}`}
    >
      <span className="flex h-9 w-14 items-center justify-center text-lg leading-none"><Plus size={18} /></span>
      <span className={`font-medium ${needed ? "text-slate-700" : ""}`}>{label}</span>
      <span className="text-[10px]">{!needed ? "not needed" : requested ? `Requested ${requested}` : "Add"}</span>
    </button>
  );
}

export default function DocumentsTab({ people, documents, requests, printLog, onAdd, onRemove, onPrint, onRequest }) {
  const [viewing, setViewing] = useState(null);

  const status = people.map((person) => {
    const needed = requiredDocs(person);
    const collected = needed.filter((t) => documents.some((d) => d.personId === person.id && d.type === t)).length;
    return { person, needed, collected };
  });
  const totalNeeded = status.reduce((n, s) => n + s.needed.length, 0);
  const totalCollected = status.reduce((n, s) => n + s.collected, 0);
  const anyMissing = totalCollected < totalNeeded;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold text-slate-900">Documents · {totalCollected} of {totalNeeded} collected</h3>
        {anyMissing && onRequest && <Button onClick={onRequest}><Mail size={14} /> Request missing</Button>}
        <Button onClick={() => onPrint()} disabled={!documents.length}><Printer size={14} /> Print</Button>
        <Button variant="primary" onClick={() => onAdd()}><Plus size={14} /> Add documents</Button>
      </div>

      <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
        {status.map(({ person, needed, collected }) => {
          const age = ageOn(person.dob);
          const complete = collected === needed.length;
          return (
            <section key={person.id} aria-label={`${fullName(person)} documents`} className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="mb-2.5 flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-800">{initials(person)}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{fullName(person)}</p>
                  <p className="text-xs text-slate-500">{person.relation}{age !== null && age < 18 ? ` · ${age} yrs` : ""}</p>
                </div>
                <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${complete ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>{collected} / {needed.length}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DOC_TYPES.flatMap(({ key }) => {
                  const own = documents.filter((d) => d.personId === person.id && d.type === key);
                  // Needed and missing: a dashed tile. Optional and missing: only via "+ More".
                  if (!own.length) {
                    if (!needed.includes(key) && !(key === "pan" && person.dob)) return [];
                    return [<DocTile key={key} type={key} requested={requests[`${person.id}:${key}`]} needed={needed.includes(key)} onAdd={() => onAdd(person.id, key)} />];
                  }
                  return own.map((doc) => <DocTile key={doc.id} type={key} doc={doc} onOpen={() => setViewing(doc)} />);
                })}
                <button
                  type="button"
                  onClick={() => onAdd(person.id, ["drivingLicence", "voterId"].find((t) => !documents.some((d) => d.personId === person.id && d.type === t)) || "other")}
                  aria-label={`Add more documents for ${fullName(person)}`}
                  title="Driving licence, voter ID, another photo size, any other document"
                  className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-200 p-2 text-center text-xs text-slate-500 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Plus size={16} />
                  <span className="font-medium">More</span>
                  <span className="text-[10px]">licence, voter ID…</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <details className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
        <summary className="cursor-pointer text-slate-700">Print history ({printLog.length})</summary>
        {printLog.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Nothing printed yet. Every print is recorded here with who printed it and why.</p>
        ) : (
          <table className="mt-2 w-full text-left text-xs">
            <thead className="text-slate-500"><tr><th className="py-1 pr-3 font-medium">When</th><th className="pr-3 font-medium">By</th><th className="pr-3 font-medium">Reason</th><th className="font-medium">Documents</th></tr></thead>
            <tbody>
              {printLog.map((e, i) => (
                <tr key={i} className="border-t border-slate-100 align-top text-slate-700">
                  <td className="whitespace-nowrap py-1 pr-3">{new Date(e.at).toLocaleString("en-IN")}</td>
                  <td className="pr-3">{e.by}</td>
                  <td className="pr-3">{e.reason}</td>
                  <td>{e.documents.map((d) => `${d.person} · ${d.type}`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>

      {viewing && (
        <DocumentViewer
          doc={viewing}
          person={people.find((p) => p.id === viewing.personId)}
          onClose={() => setViewing(null)}
          onPrint={() => { const d = viewing; setViewing(null); onPrint([d.id]); }}
          onReplace={() => { const d = viewing; setViewing(null); onAdd(d.personId, d.type, d.id); }}
          onRemove={() => { const d = viewing; setViewing(null); onRemove(d); }}
        />
      )}
    </div>
  );
}
