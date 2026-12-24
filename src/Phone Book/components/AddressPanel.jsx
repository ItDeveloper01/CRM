import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import MessageBox from "../../MessageBox";
import { MESSAGE_TYPES } from "../../Constants";
import { addressHasContent, isOtherAddressType, resolveAddressType, withoutRemovedAddresses } from "../phoneBookV8";

// Address panel on the right of the Personal details tab (compact cards like an
// online-shop "Select a delivery address" list). Everything is typed by hand;
// City and Area suggest values from the CRM city/area list but accept any text.
// Release V8: for a saved contact, adding, editing and choosing the primary go to the CRM at once
// (dbo.LeadAddress). Removing only marks the address (removed: true, with Undo); it is removed in the CRM
// by the contact's Save button. For a new contact everything goes with the Save button.
// The type buttons (Home, Work, Office, Other) come from CRMMaster.AddressTypeMaster.

let draftNumber = 0; // keeps ids apart when two drafts are made in the same millisecond
export const blankAddressDraft = () => ({
  id: `address_${Date.now()}_${(draftNumber += 1)}`,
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

function AddressForm({ draft, setDraft, errors, cityAreas, addressTypes, addressTypesError, onSave, onCancel, onSelectType, filledTypeIds, saveLabel, saving, isNew }) {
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
            onClick={() => onSelectType(type.addressTypeId)}
          >
            {type.name}
            {filledTypeIds.has(type.addressTypeId) && <span aria-hidden="true"> ✓</span>}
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
        <button type="button" className="phonebook-address-save" onClick={onSave} disabled={saving}>
          {saveLabel}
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

export default function AddressPanel({ addresses = [], setAddresses, setAddressesOnForm = setAddresses, onPopupTouched = () => {}, cityAreas = {}, addressTypes = [], addressTypesError = "", savesAtOnce = false }) {
  // editing: null, "new" or the id of the address being edited
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  // Every type has its own values in the popup, like tabs: type id -> what was typed for the types not shown
  const [otherDrafts, setOtherDrafts] = useState({});
  const [saving, setSaving] = useState(false);

  const [removingId, setRemovingId] = useState(null); // the address the user is asked about

  const all = addresses.filter(addressHasContent); // with the ones marked as removed
  const saved = withoutRemovedAddresses(all);
  const removed = all.filter((a) => a.removed);

  const toDraft = (address) => {
    const { addressTypeId, addressName } = resolveAddressType(address, addressTypes);
    return { ...blankAddressDraft(), ...address, addressTypeId, addressName };
  };
  // while editing, another type opens the saved address of that type (null = none, so a new one)
  const getSavedDraft = (addressTypeId) => {
    if (editing === "new") return null;
    const address = saved.find((a) => resolveAddressType(a, addressTypes).addressTypeId === addressTypeId);
    return address ? toDraft(address) : null;
  };
  const isSaved = (item) => saved.some((a) => a.id === item?.id);
  const isNewDraft = !isSaved(draft);
  const selectType = (addressTypeId) => {
    if (addressTypeId === draft.addressTypeId) return;
    const { [addressTypeId]: typedBefore, ...rest } = otherDrafts;
    setOtherDrafts({ ...rest, [draft.addressTypeId]: draft });
    setDraft(typedBefore || getSavedDraft(addressTypeId) || { ...blankAddressDraft(), addressTypeId });
    setErrors({});
  };
  // The types to save: every type that has something typed, in the order of the master
  const hasValues = (item) => isSaved(item) || addressHasContent(item) || Boolean(String(item.addressName || "").trim());
  const draftsToSave = () => {
    const order = (item) => addressTypes.findIndex((type) => type.addressTypeId === item.addressTypeId);
    const filled = [draft, ...Object.values(otherDrafts)].filter(hasValues).sort((a, b) => order(a) - order(b));
    return filled.length ? filled : [draft];
  };
  const popupDrafts = draft ? draftsToSave() : [];

  const startAdd = () => {
    // suggest the first type (Home, Work, Office) the contact does not have yet
    const used = new Set(saved.map((a) => resolveAddressType(a, addressTypes).addressTypeId));
    const suggested =
      addressTypes.find((type) => !isOtherAddressType(type) && !used.has(type.addressTypeId)) || addressTypes[0];
    setDraft({ ...blankAddressDraft(), addressTypeId: suggested?.addressTypeId ?? null });
    setOtherDrafts({});
    setErrors({});
    setEditing("new");
  };
  const startEdit = (address) => {
    setDraft(toDraft(address));
    setOtherDrafts({});
    setErrors({});
    setEditing(address.id);
  };
  const cancel = () => {
    onPopupTouched(false);
    setEditing(null);
    setDraft(null);
    setOtherDrafts({});
    setErrors({});
  };
  const cleanDraft = (item) => {
    const clean = Object.fromEntries(
      Object.entries(item).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
    );
    const type = addressTypes.find((entry) => entry.addressTypeId === clean.addressTypeId);
    if (type) {
      if (!isOtherAddressType(type)) clean.addressName = "";
      clean.addressType = clean.addressName || type.name;
    }
    return { clean, errors: validateDraft(clean, type) };
  };
  const save = async () => {
    const checked = popupDrafts.map((item) => ({ item, ...cleanDraft(item) }));
    const wrong =
      checked.find(({ item, errors: found }) => item === draft && Object.keys(found).length) ||
      checked.find(({ errors: found }) => Object.keys(found).length);
    if (wrong) {
      // show the type that needs attention, with its messages
      if (wrong.item !== draft) selectType(wrong.item.addressTypeId);
      setErrors(wrong.errors);
      return;
    }
    let next = all;
    checked.forEach(({ clean }) => {
      next = isSaved(clean)
        ? next.map((a) => (a.id === clean.id ? { ...clean, isPrimary: !!a.isPrimary } : a))
        : [...next, { ...clean, isPrimary: !next.some((a) => a.isPrimary) }];
    });
    if (next.length && !next.some((a) => a.isPrimary)) next = next.map((a, i) => ({ ...a, isPrimary: i === 0 }));
    const result = setAddresses(next);
    if (typeof result?.then === "function") {
      setSaving(true);
      const done = await result;
      setSaving(false);
      if (done === false) return; // not saved: the popup stays open with what was typed
    }
    cancel();
  };
  const makePrimary = (id) => setAddresses(all.map((a) => ({ ...a, isPrimary: a.id === id })));
  const labelOf = (address) => address.addressType || "Address";
  const markRemoved = (id, isRemoved) =>
    setAddressesOnForm(all.map((a) => (a.id === id ? { ...a, removed: isRemoved } : a)));
  const removing = saved.find((a) => a.id === removingId);
  // the address that takes over when the primary one is removed
  const nextPrimary = removing?.isPrimary ? saved.find((a) => a.id !== removingId) : null;
  const saveButton = savesAtOnce ? "Update Contact" : "Save Contact";
  const confirmRemove = () => {
    markRemoved(removing.id, true);
    setRemovingId(null);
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
                  <button type="button" onClick={() => setRemovingId(address.id)}>Remove</button>
                </div>
              )}
            </li>
        ))}
      </ul>
      {editing === null && removed.map((address) => (
        <div key={address.id} role="status" className="phonebook-address-removed">
          <span>
            <strong>{labelOf(address)}</strong> will be removed when you click {saveButton}.
          </span>
          <button
            type="button"
            aria-label={`Undo removing ${labelOf(address)}`}
            onClick={() => markRemoved(address.id, false)}
          >
            Undo
          </button>
        </div>
      ))}
      {removing && createPortal(
        <div style={{ position: "relative", zIndex: 100000 }}>
          <MessageBox
            show
            type={MESSAGE_TYPES.QUESTION}
            message={`Remove the "${labelOf(removing)}" address?${
              nextPrimary ? `\n"${labelOf(nextPrimary)}" will become the primary address.` : ""
            }\nIt is removed from the CRM only when you click ${saveButton}. Until then you can undo it.`}
            yesLabel="Remove"
            noLabel="Keep"
            onClose={() => setRemovingId(null)}
            onConfirm={confirmRemove}
            confirmMode={true}
          />
        </div>,
        document.body,
      )}
      {editing !== null && draft && (
        <AddressDialog title={isNewDraft ? "Add address" : "Edit address"} onCancel={cancel}>
          <AddressForm
            draft={draft}
            setDraft={(change) => {
              onPopupTouched(true);
              setDraft(change);
            }}
            errors={errors}
            cityAreas={cityAreas}
            addressTypes={addressTypes}
            addressTypesError={addressTypesError}
            onSave={save}
            onCancel={cancel}
            onSelectType={selectType}
            filledTypeIds={new Set(popupDrafts.filter(hasValues).map((item) => item.addressTypeId))}
            saveLabel={
              saving ? "Saving..."
                : popupDrafts.length > 1 ? `Save ${popupDrafts.length} addresses`
                : isSaved(popupDrafts[0]) ? "Save address" : "Add address"
            }
            saving={saving}
            isNew={isNewDraft}
          />
        </AddressDialog>
      )}
      <p className="phonebook-address-note">
        {savesAtOnce
          ? "Added and edited addresses are saved to the CRM at once. A removal is saved when you click Update Contact."
          : "The addresses are saved to the CRM when you save the new contact."}
      </p>
    </aside>
  );
}
