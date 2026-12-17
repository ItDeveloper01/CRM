// PROTOTYPE: Family and groups tab. Each relative shows whether they are in the phone book
// and which documents are collected, missing, requested or expiring.
import React, { useState } from "react";
import { Mail, Plus, Printer, Trash2, Users } from "lucide-react";
import { Button, Input, Tag, enterKey, fullName } from "./ui";
import { docLabel, docTitle, expiryState, isoToDmy, requiredDocs } from "./sampleData";

export function docStatusFor(person, documents, requests) {
  const req = requiredDocs(person);
  const items = req.map((type) => {
    const doc = documents.find((d) => d.personId === person.id && d.type === type);
    const exp = doc ? expiryState(doc) : "";
    const requested = requests[`${person.id}:${type}`];
    return { type, doc, state: doc ? (exp || "ok") : requested ? "requested" : "missing", requested };
  });
  const collected = items.filter((i) => i.doc).length;
  // Documents on file beyond the needed ones: driving licence, voter ID, other documents, and so on
  const extras = documents
    .filter((d) => d.personId === person.id && !req.includes(d.type))
    .map((doc) => ({ type: doc.type, doc, label: docTitle(doc), state: expiryState(doc) || "ok", optional: true }));
  return { items, extras, collected, total: req.length, complete: collected === req.length };
}

const TONE = { ok: "ok", expiring: "warn", expired: "bad", requested: "info", missing: "none" };
const TITLE = { ok: "Collected", expiring: "Expires within 6 months", expired: "Expired", requested: "Requested", missing: "Missing" };

function PersonCard({ person, documents, requests, onAddDocuments, onOpenProfile, onAddToPhoneBook, onRemove }) {
  const s = docStatusFor(person, documents, requests);
  const self = person.relation === "Self";
  return (
    <div className={`rounded-xl border bg-white p-3 ${self ? "border-blue-200" : "border-slate-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {fullName(person)} <span className="font-normal text-slate-500">· {person.relation}</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {[person.phone, person.dob && `DOB ${isoToDmy(person.dob)}`].filter(Boolean).join(" · ") || "No phone or date of birth yet"}
          </p>
        </div>
        {!self && (person.contactId ? <Tag tone="ok">In phone book</Tag> : <Tag tone="none">Not in phone book</Tag>)}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {s.items.map((i) => {
          const count = documents.filter((d) => d.personId === person.id && d.type === i.type).length;
          return (
            <Tag key={i.type} tone={TONE[i.state]} title={`${TITLE[i.state]}${i.requested ? ` on ${i.requested}` : ""}`}>
              {docLabel(i.type)}{count > 1 ? ` ×${count}` : ""}{i.doc?.fields?.masked ? " (masked)" : ""}
            </Tag>
          );
        })}
        {s.extras.map((i) => (
          <Tag key={i.doc.id} tone={TONE[i.state]} title={`${TITLE[i.state]} · optional`}>
            {i.label}
          </Tag>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className={s.complete ? "font-semibold text-green-700" : "text-slate-600"}>
          Documents: {s.complete ? "complete" : `${s.collected} of ${s.total}`}
        </span>
        <span className="flex flex-wrap gap-3">
          <button type="button" className="font-medium text-blue-700 hover:underline" onClick={() => onAddDocuments(person)}>{s.complete ? "Add more" : "Add documents"}</button>
          {!self && person.contactId && <button type="button" className="font-medium text-blue-700 hover:underline" onClick={() => onOpenProfile(person)}>Open profile</button>}
          {!self && !person.contactId && <button type="button" className="font-medium text-blue-700 hover:underline" onClick={() => onAddToPhoneBook(person)}>Add to phone book</button>}
          {!self && <button type="button" className="text-red-600 hover:underline" onClick={() => onRemove(person)} aria-label={`Remove ${fullName(person)}`}><Trash2 size={13} /></button>}
        </span>
      </div>
    </div>
  );
}

export default function FamilyTab({ people, documents, requests, groups, onAddRelative, onAddDocuments, onOpenProfile, onAddToPhoneBook, onRemove, onRequest, onPrint, onAddGroup }) {
  const [groupName, setGroupName] = useState("");
  const addGroup = () => {
    if (!groupName.trim()) return;
    onAddGroup(groupName.trim());
    setGroupName("");
  };
  const relatives = people.filter((p) => p.relation !== "Self");
  const complete = people.filter((p) => docStatusFor(p, documents, requests).complete).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Family and relatives ({relatives.length})</h3>
          <p className="text-xs text-slate-500">Documents complete for {complete} of {people.length} people (including {people[0]?.firstName})</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRequest}><Mail size={14} /> Request missing documents</Button>
          <Button onClick={onPrint}><Printer size={14} /> Print family documents</Button>
          <Button variant="primary" onClick={onAddRelative}><Plus size={14} /> Add relative</Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {people.map((p) => (
          <PersonCard key={p.id} person={p} documents={documents} requests={requests} onAddDocuments={onAddDocuments} onOpenProfile={onOpenProfile} onAddToPhoneBook={onAddToPhoneBook} onRemove={onRemove} />
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <Tag tone="ok">Collected</Tag><Tag tone="warn">Expiring</Tag><Tag tone="bad">Expired</Tag><Tag tone="info">Requested</Tag><Tag tone="none">Missing</Tag>
        <span>PAN is not counted for children under 18.</span>
      </p>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Groups ({groups.length})</h3>
        <div className="space-y-2">
          {groups.map((g) => (
            <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <span className="flex items-center gap-2 font-medium text-slate-800"><Users size={15} className="text-slate-400" /> {g.name}</span>
              <span className="text-xs text-slate-500">
                {g.members.length} members · {g.members.filter((id) => { const p = people.find((x) => x.id === id); return p && docStatusFor(p, documents, requests).complete; }).length} with documents complete
              </span>
            </div>
          ))}
          <div className="flex gap-2">
            <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} onKeyDown={enterKey(addGroup)} placeholder="New group, e.g. Goa trip, Mar 2027" className="max-w-sm" />
            <Button onClick={addGroup}>Add group</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
