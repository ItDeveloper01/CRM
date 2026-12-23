import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addressHasContent, isOtherAddressType, resolveAddressType } from "../phoneBookV8";

// Address panel on the right of the Personal details tab (compact cards like an
// online-shop "Select a delivery address" list). Everything is typed by hand;
// City and Area suggest values from the CRM city/area list but accept any text.
// Release V8: the whole list is saved to the CRM (dbo.LeadAddress) with the contact's Save button.
// The type buttons (Home, Work, Office, Other) come from CRMMaster.AddressTypeMaster.

export const blankAddressDraft = () => ({
  id: `address_${Date.now()}`,
  addressTypeId: null,
  addressName: "",
  addressType: "",
  plotNo: "",
  lane: "",
  landmark: "",
  area: "",
  city: "",
  state: "",
  pinCode: "",
  country: "India",
  isPrimary: false,
});

const validateDraft = (draft, type) => {
  const errors = {};
  if (!draft.addressTypeId) errors.addressTypeId = "Choose an address type.";
  if (isOtherAddressType(type) && !String(draft.addressName || "").trim())
    errors.addressName = "Give the address a name.";
  if (!String(draft.city || "").trim()) errors.city = "City is required.";
  const pin = String(draft.pinCode || "").trim();
  const isIndia = !draft.country || /^india$/i.test(String(draft.country).trim());
  if (pin && isIndia && !/^[1-9][0-9]{5}$/.test(pin))
    errors.pinCode = "Pincode must be 6 digits.";
  if (pin && !isIndia && !/^[A-Za-z0-9 -]{3,10}$/.test(pin))
    errors.pinCode = "Enter a valid postal code.";
  return errors;
};

function AddressLines({ address }) {
  const line1 = [address.plotNo, address.lane].filter(Boolean).join(", ");
  const line2 = [address.landmark && `Near ${address.landmark}`, address.area]
    .filter(Boolean)
    .join(", ");
  const line3 = [
    address.city,
    address.state,
    address.pinCode,
  ].filter(Boolean).join(", ");
  return (
    <div className="phonebook-address-lines">
      {line1 && <span>{line1}</span>}
      {line2 && <span>{line2}</span>}
      {line3 && <span>{line3}</span>}
      {address.country && !/^india$/i.test(address.country) && <span>{address.country}</span>}
    </div>
  );
}

function AddressForm({ draft, setDraft, errors, cityAreas, addressTypes, addressTypesError, onSave, onCancel, isNew }) {
  const set = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  const isCustomName = isOtherAddressType(
    addressTypes.find((type) => type.addressTypeId === draft.addressTypeId),
  );
  const areaOptions = cityAreas[draft.city] || [];
  const err = (field) =>
    errors[field] ? (
      <span id={`address-${field}-error`} role="alert" className="phonebook-address-error">
        {errors[field]}
      </span>
    ) : null;
  const input = (field, label, props = {}) => (
    <div className={`phonebook-address-field ${props.wide ? "is-wide" : ""}`}>
      <label>
      <span>{label}</span>
      <input
        value={draft[field] || ""}
        onChange={(e) => set(field, props.transform ? props.transform(e.target.value) : e.target.value)}
        aria-invalid={Boolean(errors[field])}
        aria-describedby={errors[field] ? `address-${field}-error` : undefined}
        placeholder={props.placeholder}
        list={props.list}
        inputMode={props.inputMode}
        maxLength={props.maxLength}
      />
      </label>
      {err(field)}
    </div>
  );

  return (
    <div className="phonebook-address-form" role="group" aria-label={isNew ? "New address" : "Edit address"}>
      <div className="phonebook-address-names" role="radiogroup" aria-label="Address type">
        {addressTypes.map((type) => (
          <button
            key={type.addressTypeId}
            type="button"
            role="radio"
            aria-checked={draft.addressTypeId === type.addressTypeId}
            className={`phonebook-address-chip ${draft.addressTypeId === type.addressTypeId ? "is-selected" : ""}`}
            onClick={() => set("addressTypeId", type.addressTypeId)}
          >
            {type.name}
          </button>
        ))}
        {addressTypes.length === 0 && (
          <span className="phonebook-address-error">
            {addressTypesError || "Address types are not loaded yet."}
          </span>
        )}
        {err("addressTypeId")}
      </div>
      {isCustomName && input("addressName", "Address name", { placeholder: "e.g. Mumbai flat, Farm house", wide: true, maxLength: 50 })}
      {input("plotNo", "Flat / House no., Building", { placeholder: "e.g. B-302, Sai Residency", wide: true })}
      {input("lane", "Street / Road", { placeholder: "e.g. Karve Road", wide: true })}
      {input("landmark", "Landmark", { placeholder: "e.g. Opp. City Pride", wide: true })}
      {input("city", "City *", { placeholder: "Type or pick", list: "phonebook-address-cities" })}
      {input("area", "Area", { placeholder: "Type or pick", list: "phonebook-address-areas" })}
      {input("state", "State", { placeholder: "e.g. Maharashtra" })}
      {input("pinCode", "Pincode", {
        placeholder: "6 digits",
        inputMode: "numeric",
        maxLength: 10,
        transform: (v) => (/^india$/i.test(String(draft.country || "India").trim()) ? v.replace(/\D/g, "").slice(0, 6) : v),
      })}
      {input("country", "Country", { placeholder: "India", wide: true })}
      <datalist id="phonebook-address-cities">
        {Object.keys(cityAreas).map((city) => <option key={city} value={city} />)}
      </datalist>
      <datalist id="phonebook-address-areas">
        {areaOptions.map((area) => <option key={area} value={area} />)}
      </datalist>
      <div className="phonebook-address-form-actions">
        <button type="button" className="phonebook-address-save" onClick={onSave}>
          {isNew ? "Add address" : "Save address"}
        </button>
        <button type="button" className="phonebook-address-cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// Add / edit address opens in a popup over the page, so the user does not have to scroll to it.
function AddressDialog({ title, onCancel, children }) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  // runs once when the popup opens: focus the first box, Esc closes
  useEffect(() => {
    const first = dialogRef.current?.querySelector("input");
    first?.focus();
    const onKey = (e) => { if (e.key === "Escape") cancelRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return createPortal(
    <div className="phonebook-address-modal-backdrop">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="phonebook-address-modal"
      >
        <div className="phonebook-address-modal-head">
          <h3>{title}</h3>
          <button type="button" aria-label="Close" onClick={onCancel}>×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export default function AddressPanel({ addresses = [], setAddresses, cityAreas = {}, addressTypes = [], addressTypesError = "" }) {
  // editing: null, "new" or the id of the address being edited
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});

  const saved = addresses.filter(addressHasContent);

  const startAdd = () => {
    // suggest the first type (Home, Work, Office) the contact does not have yet
    const used = new Set(saved.map((a) => resolveAddressType(a, addressTypes).addressTypeId));
    const suggested =
      addressTypes.find((type) => !isOtherAddressType(type) && !used.has(type.addressTypeId)) || addressTypes[0];
    setDraft({ ...blankAddressDraft(), addressTypeId: suggested?.addressTypeId ?? null });
    setErrors({});
    setEditing("new");
  };
  const startEdit = (address) => {
    const { addressTypeId, addressName } = resolveAddressType(address, addressTypes);
    setDraft({ ...blankAddressDraft(), ...address, addressTypeId, addressName });
    setErrors({});
    setEditing(address.id);
  };
  const cancel = () => {
    setEditing(null);
    setDraft(null);
    setErrors({});
  };
  const save = () => {
    const clean = Object.fromEntries(
      Object.entries(draft).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
    );
    const type = addressTypes.find((item) => item.addressTypeId === clean.addressTypeId);
    if (type) {
      if (!isOtherAddressType(type)) clean.addressName = "";
      clean.addressType = clean.addressName || type.name;
    }
    const found = validateDraft(clean, type);
    setErrors(found);
    if (Object.keys(found).length) return;
    let next =
      editing === "new"
        ? [...saved, { ...clean, isPrimary: saved.length === 0 }]
        : saved.map((a) => (a.id === editing ? { ...clean, isPrimary: a.isPrimary } : a));
    if (next.length && !next.some((a) => a.isPrimary)) next = next.map((a, i) => ({ ...a, isPrimary: i === 0 }));
    setAddresses(next);
    cancel();
  };
  const makePrimary = (id) => setAddresses(saved.map((a) => ({ ...a, isPrimary: a.id === id })));
  const remove = (id) => {
    const target = saved.find((a) => a.id === id);
    const label = target?.addressType || "this address";
    if (!window.confirm(`Remove the "${label}" address?`)) return;
    let next = saved.filter((a) => a.id !== id);
    if (next.length && !next.some((a) => a.isPrimary)) next = next.map((a, i) => ({ ...a, isPrimary: i === 0 }));
    setAddresses(next);
    if (editing === id) cancel();
  };

  return (
    <aside className="phonebook-address-panel" aria-label="Addresses">
      <div className="phonebook-address-head">
        <h3>Addresses</h3>
        {editing === null && (
          <button type="button" className="phonebook-address-add" onClick={startAdd}>
            ＋ Add address
          </button>
        )}
      </div>
      {saved.length === 0 && editing === null && (
        <p className="phonebook-address-empty">No address added yet.</p>
      )}
      <ul className="phonebook-address-list">
        {saved.map((address) => (
            <li
              key={address.id}
              className={`phonebook-address-card ${address.isPrimary ? "is-primary" : ""}`}
            >
              <label className="phonebook-address-select">
                <input
                  type="radio"
                  name="phonebook-primary-address"
                  checked={!!address.isPrimary}
                  onChange={() => makePrimary(address.id)}
                  aria-label={`Use ${address.addressType || "address"} as primary address`}
                />
                <span className="phonebook-address-body">
                  <span className="phonebook-address-title">
                    <span className="phonebook-address-name">{address.addressType || "Address"}</span>
                    {address.isPrimary && <span className="phonebook-address-primary">Primary</span>}
                  </span>
                  <AddressLines address={address} />
                </span>
              </label>
              {editing === null && (
                <div className="phonebook-address-actions">
                  <button type="button" onClick={() => startEdit(address)}>Edit</button>
                  <button type="button" onClick={() => remove(address.id)}>Remove</button>
                </div>
              )}
            </li>
        ))}
      </ul>
      {editing !== null && draft && (
        <AddressDialog title={editing === "new" ? "Add address" : "Edit address"} onCancel={cancel}>
          <AddressForm
            draft={draft}
            setDraft={setDraft}
            errors={errors}
            cityAreas={cityAreas}
            addressTypes={addressTypes}
            addressTypesError={addressTypesError}
            onSave={save}
            onCancel={cancel}
            isNew={editing === "new"}
          />
        </AddressDialog>
      )}
      <p className="phonebook-address-note">
        Addresses are saved to the CRM when you save the contact.
      </p>
    </aside>
  );
}
