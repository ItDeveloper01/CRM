// PROTOTYPE: the new Phone Book contact tabs (Family and groups, Documents, Preferences).
// Used inside src/Phone Book/PhoneBookRevamp.jsx (lines marked "PROTOTYPE").
// Data is kept in memory per contact until the page is reloaded: nothing is saved to the CRM yet.
import React, { useEffect, useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import { Button, fullName } from "./ui";
import {
  INITIAL_DOCUMENTS, INITIAL_GROUPS, INITIAL_PEOPLE, INITIAL_PREFERENCES, PRINT_REASONS,
  docLabel, docTitle, docType, requiredDocs, todayDmy,
} from "./sampleData";
import { sampleImagesFor } from "./sampleImages";
import FamilyTab from "./FamilyTab";
import DocumentsTab from "./DocumentsTab";
import PreferencesTab from "./PreferencesTab";
import AddRelativeDialog from "./AddRelativeDialog";
import AddDocumentDialog from "./AddDocumentDialog";
import PrintDocuments from "./PrintDocuments";
import RequestDocumentsDialog from "./RequestDocumentsDialog";

// Tab definitions to add to the Phone Book tab bar
export const EXTRA_TAB_DEFINITIONS = [
  { key: "relatives", label: "Family and groups" },
  { key: "documents", label: "Documents" },
  { key: "preferences", label: "Preferences" },
];

const EMPTY_PREFERENCES = { hobbies: [], interests: [], destinations: [], travelStyle: "", food: "", seat: "", frequentFlyer: [] };
const blankData = () => ({ relatives: [], documents: [], requests: {}, groups: [], prefs: EMPTY_PREFERENCES, printLog: [] });

// One entry per contact for this browser session
const store = new Map();

const firstValue = (list, key) => (Array.isArray(list) ? list.find((x) => x?.[key])?.[key] || "" : "");
// "+91 98220 11223" from a Phone Book phones list (Primary first)
const phoneText = (phones) => {
  const list = Array.isArray(phones) ? phones : [];
  const p = list.find((x) => x?.type === "Primary" && x?.number) || list.find((x) => x?.number);
  return p ? [p.countryCode, p.number].filter(Boolean).join(" ") : "";
};

export default function PhoneBookExtraTabs({ activeTab, contact = {}, contacts = [], branches = [], countries = [], printedBy = "You" }) {
  const storeKey = contact.id ? String(contact.id) : "new";
  const [data, setData] = useState(() => store.get(storeKey) || blankData());
  const [loadedKey, setLoadedKey] = useState(storeKey);

  // Switch to the other contact's data when a different contact is opened
  if (loadedKey !== storeKey) {
    setLoadedKey(storeKey);
    setData(store.get(storeKey) || blankData());
  }
  useEffect(() => {
    store.set(loadedKey, data);
  }, [loadedKey, data]);

  const update = (key, fn) => setData((d) => ({ ...d, [key]: typeof fn === "function" ? fn(d[key]) : fn }));

  const [addRelative, setAddRelative] = useState(null);
  const [addDocument, setAddDocument] = useState(null);
  const [print, setPrint] = useState(null);
  const [requesting, setRequesting] = useState(false);
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const branchName = (id) => branches.find((b) => String(b.id) === String(id))?.branch || "";

  // The open contact is "Self"; their details always come from the Personal details tab
  const mainContact = {
    id: contact.id ? String(contact.id) : "new",
    prefix: contact.prefix,
    firstName: contact.firstName || "This contact",
    lastName: contact.lastName || "",
    gender: contact.gender,
    homeBranchId: contact.homeBranchId || "",
    email: firstValue(contact.emails, "email"),
    phone: phoneText(contact.phones),
  };
  const self = {
    id: "self",
    firstName: mainContact.firstName,
    lastName: mainContact.lastName,
    relation: "Self",
    gender: contact.gender,
    dob: contact.dateOfBirth || "",
    phone: mainContact.phone,
    contactId: mainContact.id,
  };
  const people = [self, ...data.relatives];

  const phoneBook = useMemo(
    () => contacts.filter((c) => c && (c.firstName || c.lastName)).map((c) => ({
      id: String(c.id),
      firstName: c.firstName || "",
      lastName: c.lastName || "",
      gender: c.gender || "",
      dob: c.dateOfBirth || "",
      phone: phoneText(c.phones),
      branch: branchName(c.homeBranchId),
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contacts, branches],
  );

  const missing = people.flatMap((p) => requiredDocs(p)
    .filter((type) => !data.documents.some((d) => d.personId === p.id && d.type === type))
    .map((type) => ({ personId: p.id, personName: fullName(p), type })));

  const isEmpty = !data.relatives.length && !data.documents.length && !data.groups.length && !data.prefs.hobbies.length;
  const fillSample = () => {
    const relatives = INITIAL_PEOPLE.filter((p) => p.relation !== "Self").map((p) => ({ ...p, lastName: mainContact.lastName || p.lastName }));
    const everyone = [self, ...relatives];
    setData({
    ...blankData(),
    relatives,
    documents: INITIAL_DOCUMENTS.map((d) => ({ ...d, ...sampleImagesFor(d, everyone.find((p) => p.id === d.personId)) })),
    groups: INITIAL_GROUPS,
    prefs: INITIAL_PREFERENCES,
    });
  };

  // ---------- actions ----------
  const saveRelative = (person, { andAddDocuments, addedToPhoneBook }) => {
    update("relatives", (list) => [...list, person]);
    const back = addRelative?.returnToDocType ? addRelative : null;
    setAddRelative(null);
    setToast(`${fullName(person)} added as ${person.relation}${addedToPhoneBook ? " and to the phone book" : ""}.`);
    // Back to the documents dialog with what was already filled in
    if (back || andAddDocuments) setAddDocument({ personId: person.id, type: back?.returnToDocType || "passport", drafts: back?.drafts });
  };

  const saveDocuments = (docs) => {
    const key = (d) => `${d.personId}:${d.type}`;
    const keys = new Set(docs.map(key));
    // One of each type, except photos and other documents (several allowed): those replace only on "Replace"
    const single = new Set(docs.filter((d) => !docType(d.type).multiple).map(key));
    const replacedIds = new Set(docs.map((d) => d.replacesId).filter(Boolean));
    const isReplaced = (d) => single.has(key(d)) || replacedIds.has(d.id);
    const replaced = data.documents.filter(isReplaced).length;
    const today = todayDmy();
    update("documents", (list) => [...list.filter((d) => !isReplaced(d)), ...docs.map(({ replacesId, ...d }) => ({ ...d, addedOn: today }))]);
    update("requests", (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.has(k))));
    setAddDocument(null);
    const who = fullName(people.find((p) => p.id === docs[0].personId));
    setToast(`${docs.map(docTitle).join(", ")} saved for ${who}${replaced ? ` (${replaced} replaced)` : ""}.`);
  };

  const removePerson = (person) => {
    if (!window.confirm(`Remove ${fullName(person)} from the family? Their documents are removed too.`)) return;
    update("relatives", (list) => list.filter((p) => p.id !== person.id));
    update("documents", (list) => list.filter((d) => d.personId !== person.id));
    update("groups", (gs) => gs.map((g) => ({ ...g, members: g.members.filter((id) => id !== person.id) })));
  };

  const removeDocument = (doc) => {
    if (!window.confirm(`Remove ${fullName(people.find((p) => p.id === doc.personId))}'s ${docTitle(doc).toLowerCase()}?`)) return;
    update("documents", (list) => list.filter((d) => d.id !== doc.id));
  };

  const sendRequest = (items, { to }) => {
    const today = todayDmy();
    update("requests", (r) => ({ ...r, ...Object.fromEntries(items.map((m) => [`${m.personId}:${m.type}`, today])) }));
    setRequesting(false);
    setToast(`Request for ${items.length} document(s) prepared for ${to}. (Prototype: no email sent.)`);
  };

  if (!EXTRA_TAB_DEFINITIONS.some((t) => t.key === activeTab)) return null;

  return (
    <div className="space-y-4 p-1">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <FlaskConical size={14} />
        <span><strong>Prototype:</strong> kept only until the page is reloaded, not saved to the CRM yet. Document auto-read works for real.</span>
        {isEmpty && <Button className="ml-auto px-2 py-0.5 text-xs" onClick={fillSample}>Fill sample data</Button>}
      </div>

      {activeTab === "relatives" && (
        <FamilyTab
          people={people}
          documents={data.documents}
          requests={data.requests}
          groups={data.groups}
          onAddRelative={() => setAddRelative({})}
          onAddDocuments={(p) => setAddDocument({ personId: p.id, type: requiredDocs(p).find((t) => !data.documents.some((d) => d.personId === p.id && d.type === t)) || ["drivingLicence", "voterId"].find((t) => !data.documents.some((d) => d.personId === p.id && d.type === t)) || "other" })}
          onOpenProfile={(p) => setToast(`Later this opens ${fullName(p)}'s contact.`)}
          onAddToPhoneBook={(p) => { update("relatives", (list) => list.map((x) => (x.id === p.id ? { ...x, contactId: `c-new-${Date.now()}` } : x))); setToast(`${fullName(p)} marked to be added to the phone book.`); }}
          onRemove={removePerson}
          onRequest={() => setRequesting(true)}
          onPrint={() => setPrint({})}
          onAddGroup={(name) => update("groups", (gs) => [...gs, { id: `g-${Date.now()}`, name, members: ["self"] }])}
        />
      )}
      {activeTab === "documents" && (
        <DocumentsTab
          people={people}
          documents={data.documents}
          requests={data.requests}
          printLog={data.printLog}
          onAdd={(personId = "", type = "passport", replaceId) => setAddDocument({ personId, type, replaceId })}
          onRemove={removeDocument}
          onPrint={(docIds) => setPrint({ docIds })}
          onRequest={() => setRequesting(true)}
        />
      )}
      {activeTab === "preferences" && <PreferencesTab prefs={data.prefs} setPrefs={(fn) => update("prefs", fn)} />}

      {addRelative && (
        <AddRelativeDialog
          mainContact={mainContact}
          people={people}
          phoneBook={phoneBook}
          branches={branches}
          countries={countries}
          title={addRelative.returnToDocType ? "New family member (then back to the documents)" : undefined}
          onSave={saveRelative}
          onClose={() => {
            // Cancelled from the documents dialog: go back to it with everything already filled in
            const back = addRelative.returnToDocType ? addRelative : null;
            setAddRelative(null);
            if (back) setAddDocument({ personId: back.personId || "", type: back.returnToDocType, drafts: back.drafts });
          }}
        />
      )}
      {addDocument && (
        <AddDocumentDialog
          key={`${addDocument.personId}-${addDocument.type}-${addDocument.drafts ? "back" : "new"}`}
          people={people}
          initialPersonId={addDocument.personId}
          initialType={addDocument.type}
          initialDrafts={addDocument.drafts}
          replaceId={addDocument.replaceId}
          existingTypes={(pid) => data.documents.filter((d) => d.personId === pid).map((d) => d.type)}
          onSave={saveDocuments}
          onNewMember={({ type, drafts, personId }) => { setAddDocument(null); setAddRelative({ returnToDocType: type, drafts, personId }); }}
          onClose={() => setAddDocument(null)}
        />
      )}
      {print && (
        <PrintDocuments
          people={people.map((p) => ({ id: p.id, name: fullName(p), relation: p.relation }))}
          documents={print.docIds ? data.documents.filter((d) => print.docIds.includes(d.id)) : data.documents}
          context={`Phone Book · ${fullName(mainContact)}`}
          printedBy={printedBy}
          reasons={PRINT_REASONS}
          onPrinted={(entry) => { update("printLog", (log) => [entry, ...log]); setPrint(null); setToast(`Printed ${entry.documents.length} document(s). Logged with reason "${entry.reason}".`); }}
          onClose={() => setPrint(null)}
        />
      )}
      {requesting && (
        <RequestDocumentsDialog mainContact={mainContact} missing={missing} onSend={sendRequest} onClose={() => setRequesting(false)} />
      )}
      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-[1000] -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>
      )}
    </div>
  );
}
