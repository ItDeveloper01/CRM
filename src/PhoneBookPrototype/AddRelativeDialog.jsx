// PROTOTYPE: add a relative. Search the phone book first; link an existing contact
// (tagged "In phone book") or enter a new person. A new person needs the same fields as
// Phone Book "Add contact": prefix, first and last name, gender, home branch and a primary
// mobile with country code (the last two only when they are also added to the phone book).
import React, { useMemo, useState } from "react";
import { Search, UserCheck } from "lucide-react";
import { Button, Field, Input, Modal, Select, Tag, fullName } from "./ui";
import { RELATIONS, inverseRelation } from "./sampleData";
import { validatePhonePair } from "../Phone Book/phoneValidation";

export const DEFAULT_COUNTRY_CODE = "+91";
const FALLBACK_COUNTRIES = [
  { countryName: "India", mobileCode: "+91" }, { countryName: "United Arab Emirates", mobileCode: "+971" },
  { countryName: "United States", mobileCode: "+1" }, { countryName: "United Kingdom", mobileCode: "+44" },
  { countryName: "Singapore", mobileCode: "+65" }, { countryName: "Australia", mobileCode: "+61" },
  { countryName: "Canada", mobileCode: "+1" }, { countryName: "Saudi Arabia", mobileCode: "+966" },
  { countryName: "Qatar", mobileCode: "+974" }, { countryName: "Oman", mobileCode: "+968" },
  { countryName: "Kuwait", mobileCode: "+965" }, { countryName: "Nepal", mobileCode: "+977" },
];
const toCode = (c) => { const d = String(c || "").replace(/\D/g, ""); return d ? `+${d}` : ""; };

// Country code options from the Phone Book country list: India first, then by name
function countryOptions(countries) {
  const list = (countries && countries.length ? countries : FALLBACK_COUNTRIES)
    .map((c) => ({ code: toCode(c.mobileCode), name: c.countryName || "" }))
    .filter((c) => c.code);
  const seen = new Set();
  return list
    .filter((c) => { const k = `${c.code}|${c.name}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (a.code === DEFAULT_COUNTRY_CODE ? -1 : b.code === DEFAULT_COUNTRY_CODE ? 1 : a.name.localeCompare(b.name)));
}

const digitsOnly = (s) => String(s || "").replace(/\D/g, "");

export default function AddRelativeDialog({ mainContact, people = [], phoneBook = [], branches = [], countries = [], onSave, onClose, title }) {
  const [relation, setRelation] = useState("");
  const [query, setQuery] = useState("");
  const [linked, setLinked] = useState(null);
  const [form, setForm] = useState({ prefix: "", firstName: "", lastName: "", dob: "", gender: "", homeBranchId: mainContact.homeBranchId || "", countryCode: DEFAULT_COUNTRY_CODE, mobile: "" });
  const [addToPhoneBook, setAddToPhoneBook] = useState(false);
  const codes = useMemo(() => countryOptions(countries), [countries]);
  const [errors, setErrors] = useState({});

  const alreadyLinked = new Set(people.map((p) => p.contactId).filter(Boolean));
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const qd = digitsOnly(q);
    return phoneBook
      .filter((c) => c.id !== mainContact.id)
      .filter((c) => fullName(c).toLowerCase().includes(q) || (qd.length >= 3 && digitsOnly(c.phone).includes(qd)))
      .slice(0, 6);
  }, [query, phoneBook, mainContact.id]);

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k === "countryCode" ? "mobile" : k]: "" }));
  };

  const startNew = () => {
    const [first, ...rest] = query.trim().split(/\s+/);
    setLinked(null);
    setForm((f) => ({ ...f, firstName: f.firstName || (/\d/.test(first || "") ? "" : first || ""), lastName: f.lastName || rest.join(" "), mobile: f.mobile || (/\d{5,}/.test(digitsOnly(query)) ? digitsOnly(query) : "") }));
  };

  const save = (andAddDocuments) => {
    const found = {};
    if (!relation) found.relation = "Choose the relation.";
    if (!linked) {
      // Same rules as Phone Book "Add contact"
      if (!form.prefix) found.prefix = "Prefix is required.";
      if (!form.firstName.trim()) found.firstName = "First name is required.";
      if (!form.lastName.trim()) found.lastName = "Last name is required.";
      if (!form.gender) found.gender = "Gender is required.";
      if (form.dob && new Date(form.dob).getTime() > Date.now()) found.dob = "Date of birth cannot be in the future.";
      if (addToPhoneBook && !form.homeBranchId) found.homeBranchId = "Customer home branch is required.";
      if (addToPhoneBook && !form.mobile.trim()) found.mobile = "Primary phone number is required.";
      else if (form.mobile.trim()) {
        const check = validatePhonePair(form.countryCode, form.mobile);
        if (!check.valid) found.mobile = check.message;
      }
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    const person = linked
      ? { firstName: linked.firstName, lastName: linked.lastName, gender: linked.gender, dob: linked.dob || "", phone: linked.phone, contactId: linked.id }
      : {
        ...form,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        mobile: digitsOnly(form.mobile),
        phone: form.mobile.trim() ? `${form.countryCode} ${digitsOnly(form.mobile)}` : "",
        contactId: addToPhoneBook ? `c-new-${Date.now()}` : null,
      };
    onSave({ ...person, id: `p-${Date.now()}`, relation }, { andAddDocuments, addedToPhoneBook: !linked && addToPhoneBook });
  };

  return (
    <Modal
      title={title || `Add relative to ${fullName(mainContact)}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button onClick={() => save(true)}>Save and add documents</Button>
          <Button variant="primary" onClick={() => save(false)}>Save</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Relation *" error={errors.relation}>
          <Select value={relation} onChange={(e) => setRelation(e.target.value)}>
            <option value="">Select relation</option>
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </Select>
        </Field>
        <Field label={`Shows on their profile as`} hint="Filled in automatically">
          <Input value={relation ? `${inverseRelation(relation, mainContact.gender)} (${mainContact.firstName})` : ""} readOnly className="bg-slate-50 text-slate-500" placeholder="Choose a relation first" />
        </Field>
      </div>

      {linked ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-green-300 bg-green-50 p-3">
          <div className="flex items-center gap-2">
            <UserCheck size={18} className="text-green-700" />
            <div>
              <p className="text-sm font-semibold text-slate-900">{fullName(linked)}</p>
              <p className="text-xs text-slate-600">{linked.phone} · {linked.branch}</p>
            </div>
            <Tag tone="ok">In phone book</Tag>
          </div>
          <Button variant="ghost" onClick={() => setLinked(null)}>Change</Button>
        </div>
      ) : (
        <>
          <Field label="Search phone book by name or mobile" className="mt-4">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-400" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type at least 2 letters or 3 digits" className="pl-8" autoFocus />
            </div>
          </Field>
          {query.trim().length >= 2 && (
            <div className="mt-1 overflow-hidden rounded-lg border border-slate-200">
              {matches.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={alreadyLinked.has(c.id)}
                  onClick={() => setLinked(c)}
                  className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    <span className="font-medium text-slate-900">{fullName(c)}</span>
                    <span className="text-xs text-slate-500"> · {c.phone} · {c.branch}</span>
                  </span>
                  {alreadyLinked.has(c.id) ? <Tag tone="none">Already in family</Tag> : <Tag tone="ok">In phone book</Tag>}
                </button>
              ))}
              <button type="button" onClick={startNew} className="w-full bg-slate-50 px-3 py-2 text-left text-sm font-medium text-blue-700 hover:bg-blue-50">
                + Not in phone book: add "{query.trim()}" as a new person
              </button>
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-[5rem_1fr_1fr]">
            <Field label="Prefix *" error={errors.prefix}>
              <Select value={form.prefix} onChange={(e) => set("prefix", e.target.value)}>
                <option value=""></option>
                {["Mr.", "Mrs.", "Ms.", "Master", "Miss", "Dr."].map((x) => <option key={x}>{x}</option>)}
              </Select>
            </Field>
            <Field label="First name *" error={errors.firstName}>
              <Input value={form.firstName} onChange={(e) => set("firstName", e.target.value)} />
            </Field>
            <Field label="Last name *" error={errors.lastName}>
              <Input value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />
            </Field>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Gender *" error={errors.gender}>
              <Select value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                <option value="">Select</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </Select>
            </Field>
            <Field label="Date of birth" error={errors.dob}>
              <Input type="date" value={form.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("dob", e.target.value)} />
            </Field>
            <Field label={`Home branch${addToPhoneBook ? " *" : ""}`} error={errors.homeBranchId}>
              <Select value={form.homeBranchId} onChange={(e) => set("homeBranchId", e.target.value)}>
                <option value="">Select branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.branch}</option>)}
              </Select>
            </Field>
          </div>
          <Field label={`Mobile${addToPhoneBook ? " *" : " (if they have one)"}`} error={errors.mobile} className="mt-3">
            {/* Fixed narrow code box (a select is never narrower than its longest option), number takes the rest */}
            <div className="flex max-w-md gap-2">
              <div className="w-28 shrink-0 overflow-hidden">
                <Select value={form.countryCode} onChange={(e) => set("countryCode", e.target.value)} aria-label="Country code" className="min-w-0 truncate" title={codes.find((c) => c.code === form.countryCode)?.name}>
                  {codes.map((c) => <option key={`${c.code}|${c.name}`} value={c.code}>{c.code} {c.name}</option>)}
                </Select>
              </div>
              <div className="min-w-0 flex-1">
                <Input value={form.mobile} inputMode="numeric" maxLength={15} onChange={(e) => set("mobile", e.target.value)} placeholder={form.countryCode === DEFAULT_COUNTRY_CODE ? "10-digit mobile" : "Mobile number"} aria-label="Mobile number" />
              </div>
            </div>
          </Field>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={addToPhoneBook} onChange={(e) => setAddToPhoneBook(e.target.checked)} />
            Also add {form.firstName.trim() || "this person"} to the phone book as a contact
            <span className="text-xs text-slate-500">(then home branch and mobile are required, as in Add contact)</span>
          </label>
        </>
      )}
    </Modal>
  );
}
