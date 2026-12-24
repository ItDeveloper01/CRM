import React, { useCallback, useEffect, useRef, useState } from "react";
import { Field, SelectInput, SectionTitle, TextInput } from "./PhoneBookFields";
import config from "../../config";
import AddressPanel from "./AddressPanel";

export default function PersonalDetailsTab(props) {
  // const getCustomerTypeListEndPoint = config.apiUrl + '/MasterData/GetCustomerTypeList';
  // const[customerType, setCustomerType] = useState([]);
  debugger;
  const {
    form, setValue, setCompanyDetail, handlePhotoUpload, inputClass,
    branches = [], branchLoadError = "", cityAreas = {},
    maritalStatus = [],
    companyType = [],
    companyTypeLoadError = "",
    customerTypeLoadError = "",
    maritalStatusLoadError,

    getFieldError = () => "",
    setAddresses = () => {},
    onAddressPopupTouched, // Release V8: something was typed in the address popup (false when it closes)
    setAddressesOnForm, // Release V8: changes the form only (removing an address, Undo)
    addressTypes = [],
    addressTypesError = "",
    isAdding = false,
  } = props;

  const fieldErrorProps = (field) => {
    const message = getFieldError(field);
    return {
      "aria-invalid": Boolean(message),
      "aria-describedby": message ? `${field}-error` : undefined,
      className: message ? "phonebook-personal-field-invalid" : "",
    };
  };

  const renderFieldError = (field) => {
    const message = getFieldError(field);
    return message ? (
      <span id={`${field}-error`} role="alert" className="phonebook-personal-field-error">
        {message}
      </span>
    ) : null;
  };


  // LAYOUT 2026-12-16: married contacts also get a wedding anniversary date
  const maritalName = (() => {
    const item = maritalStatus.find((m) => String(m.id ?? m.Id) === String(form.maritalStatus ?? ""));
    return String(item?.maritalStatusName ?? item?.MaritalStatusName ?? "");
  })();
  const isMarried = /married/i.test(maritalName) && !/un\s*married|never/i.test(maritalName);

  // LAYOUT 2026-12-16: sections are stacked, so tell the user what is above / below.
  // "Scroll down to fill Work info" at the bottom, "Scroll up to fill Addresses" at the top.
  const stackRef = useRef(null);
  const [hints, setHints] = useState({ up: null, down: null });
  const updateHints = useCallback(() => {
    const stack = stackRef.current;
    if (!stack || typeof stack.getBoundingClientRect !== "function") return;
    const scrolls = stack.scrollHeight > stack.clientHeight + 1 && getComputedStyle(stack).overflowY !== "visible";
    const box = scrolls ? stack.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    if (box.bottom - box.top <= 0) return;
    const sections = [...stack.querySelectorAll("[data-fill-section]")];
    let up = null;
    let down = null;
    sections.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.height === 0) return;
      // more than half of its title area hidden above / below the visible part
      if (rect.top + 40 < box.top) up = el;
      if (!down && rect.top + 40 > box.bottom) down = el;
    });
    setHints({ up: up?.dataset.fillSection || null, down: down?.dataset.fillSection || null });
  }, []);
  useEffect(() => {
    const stack = stackRef.current;
    if (!stack) return undefined;
    updateHints();
    stack.addEventListener("scroll", updateHints, { passive: true });
    window.addEventListener("scroll", updateHints, { passive: true });
    window.addEventListener("resize", updateHints);
    return () => {
      stack.removeEventListener("scroll", updateHints);
      window.removeEventListener("scroll", updateHints);
      window.removeEventListener("resize", updateHints);
    };
  }, [updateHints]);
  useEffect(() => { updateHints(); }, [updateHints, form.addresses, isMarried]);
  const goTo = (name) => {
    const el = stackRef.current?.querySelector(`[data-fill-section="${name}"]`);
    el?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  const scrollHint = (direction) => {
    const name = hints[direction];
    if (!name) return null;
    return (
      <button
        type="button"
        className={`phonebook-scroll-hint is-${direction}`}
        onClick={() => goTo(name)}
      >
        <span aria-hidden="true">{direction === "up" ? "↑" : "↓"}</span>
        {direction === "up" ? `Scroll up to fill ${name}` : `Scroll down to fill ${name}`}
      </button>
    );
  };

  return (
    // LAYOUT 2026-12-16: one column in the middle (2/3 of the width): Personal details,
    // Addresses, Work info, Business ownership. Was: details left, addresses right.
    <div className={`phonebook-personal-stack ${isMarried ? "is-married" : ""}`} ref={stackRef}>
      {scrollHint("up")}
      {/* Personal details: title outside, fields in a white bordered box,
          like "Phone numbers and email addresses" on the Phones tab */}
      <section className="phonebook-personal-section" aria-label="Personal details" data-fill-section="Personal details">
        {/* No "Personal details" heading here: the tab above already says it */}
        <div className="phonebook-personal-box grid grid-cols-2 gap-3 md:grid-cols-3">
          {/* Name row: narrow Prefix, then First / Middle / Last name */}
          <div className="phonebook-name-row col-span-full">
          {/* <Field label="Prefix *" className="xl:col-span-1"> */}
          <Field label={
              <>
                Prefix 
                <span className="text-red-500">*</span>
              </>
            }
            className="xl:col-span-1"
          >
            <SelectInput
              aria-required="true"
              {...fieldErrorProps("prefix")}
              value={form.prefix || ""}
              onChange={(e) => setValue("prefix", e.target.value)}
            >
              <option value="">Select</option>
              {form.prefix && !["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."].includes(form.prefix) && (
                <option value={form.prefix}>{form.prefix}</option>
              )}
              {[
                "Mr.",
                "Mrs.",
                "Ms.",
                "Dr.",
                "Prof.",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </SelectInput>
            {renderFieldError("prefix")}
          </Field>
          {/* <Field label="First name *"> */}
           <Field label={
              <>
                First name 
                <span className="text-red-500">*</span>
              </>
            }
            className="xl:col-span-1"
          >
            <TextInput
              aria-required="true"
              {...fieldErrorProps("firstName")}
              value={form.firstName}
              onChange={(e) =>
                setValue("firstName", e.target.value)
              }
              placeholder="e.g. Anita"
              autoFocus
            />
            {renderFieldError("firstName")}
          </Field>
          <Field label="Middle name">
            
            <TextInput
              aria-required="true"
              value={form.middleName || ""}
              onChange={(e) =>
                setValue("middleName", e.target.value)
              }
              placeholder="e.g. Kumar"
            />
          </Field>
          {/* <Field label="Last name *"> */}
          <Field label={
              <>
                Last name
                <span className="text-red-500">*</span>
              </>
            }
            className="xl:col-span-1"
          >
            <TextInput
              aria-required="true"
              {...fieldErrorProps("lastName")}
              value={form.lastName}
              onChange={(e) => setValue("lastName", e.target.value)}
              placeholder="e.g. Patil"
            />
            {renderFieldError("lastName")}
          </Field>
          </div>
          {/* Second row: Gender, Date of birth, Marital status (+ anniversary when married) */}
          <div className="phonebook-person-row col-span-full">
          {/* <Field label="Gender *"> */}
          <Field label={
              <>
                Gender
                <span className="text-red-500">*</span>
              </>
            }
            className="xl:col-span-1"
          >
            <SelectInput
              aria-required="true"
              {...fieldErrorProps("gender")}
              value={form.gender || ""}
              onChange={(e) => setValue("gender", e.target.value)}
            >
              <option value="">Select</option>
              {[
                "Female",
                "Male",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </SelectInput>
            {renderFieldError("gender")}
          </Field>
          <Field label="Date of birth">
            <TextInput
              type="date"
              value={form.dateOfBirth || ""}
              onChange={(e) =>
                setValue("dateOfBirth", e.target.value)
              }
              max={new Date().toISOString().slice(0, 10)}
            />
          </Field>
          <Field label="Marital status">
            <SelectInput
              value={form.maritalStatus || ""}
              onChange={(e) =>
                setValue("maritalStatus", e.target.value)
              }
            >
              <option value="">Select status</option>
              {/* {[
                "Single",
                "Married",
                "Divorced",
                "Widowed",
                "Separated",
                "Prefer not to say",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))} */}
              {maritalStatus.map((marStat) => (
                <option key={marStat.id} value={marStat.id}>
                  {marStat.maritalStatusName}
                </option>
              ))}

            </SelectInput>
          </Field>
          {/* LAYOUT 2026-12-16: only for married contacts */}
          {isMarried && (
            <Field label="Wedding anniversary">
              <TextInput
                type="date"
                value={form.anniversaryDate || ""}
                onChange={(e) => setValue("anniversaryDate", e.target.value)}
                min={form.dateOfBirth || undefined}
                max={new Date().toISOString().slice(0, 10)}
              />
            </Field>
          )}
          </div>
          {/* Third row: Customer home branch and Customer since */}
          <div className="phonebook-branch-row col-span-full">
          {/* <Field label="Customer home branch *"> */}
          <Field label={
              <>
                Customer home branch
                <span className="text-red-500"> *</span>
              </>
            }
            className="xl:col-span-1"
          >
            <SelectInput
              aria-required="true"
              {...fieldErrorProps("homeBranchId")}
              value={form.homeBranchId ?? ""}
              onChange={(e) =>
                setValue("homeBranchId", e.target.value)
              }
            >
              <option value="">
                {branches.length ? "Select branch" : "Loading branches…"}
              </option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.branch}
                </option>
              ))}
            </SelectInput>
            {branchLoadError && (
              <span role="alert" className="mt-1 block text-xs text-red-600">
                {branchLoadError}
              </span>
            )}
            {renderFieldError("homeBranchId")}
          </Field>
          {/* LAYOUT 2026-12-16: Customer since moved back here from the tab bar, next to the home branch */}
          {/* Release V8: set automatically (the day the customer is created); only imports may leave it blank */}
          <Field label="Customer since">
            <TextInput
              type="date"
              value={form.customerSince || (isAdding ? new Date().toLocaleDateString("en-CA") : "")}
              readOnly
              disabled
              title="Set automatically: the day the customer was created"
            />
          </Field>
          </div>
          {/* Company, Job title, Industry, Department moved to Work info (right) */}
          {/* Customer since: third row, next to Customer home branch */}
          {/* Source and User / Customer ID inputs removed (not needed) */}
          {/* <Field label="Assigned agent">
                        <TextInput
                          value={form.assignedAgent || ""}
                          onChange={(e) =>
                            setValue("assignedAgent", e.target.value)
                          }
                          placeholder="Agent name"
                        />
                      </Field> */}
          {/* Customer category moved to the right of the profile tabs (PhoneBookRevamp.jsx) */}
          {/* <Field label="Priority">
                        <SelectInput
                          value={form.priority}
                          onChange={(e) => setValue("priority", e.target.value)}
                        >
                          {["Low", "Normal", "High", "Urgent"].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </SelectInput>
                      </Field> */}
        </div>
        {/* <div className="mt-4 rounded-xl border border-slate-200 p-4">
                      <label className="flex items-start gap-3 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={!!form.isOwnCompany}
                          onChange={(e) =>
                            setValue("isOwnCompany", e.target.checked)
                          }
                          className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>
                          <strong>Own company</strong>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            Select if this contact owns or represents their own
                            business.
                          </span>
                        </span>
                      </label>
                    </div> */}
      </section>
      <section className="phonebook-stack-address" aria-label="Addresses" data-fill-section="Addresses">
        <AddressPanel
          addresses={form.addresses || []}
          setAddresses={setAddresses}
          setAddressesOnForm={setAddressesOnForm}
          onPopupTouched={onAddressPopupTouched}
          cityAreas={cityAreas}
          addressTypes={addressTypes}
          addressTypesError={addressTypesError}
          savesAtOnce={!isAdding}
        />
      </section>
      {/* Work info: the company this person WORKS FOR (employer) - its own green-grey box */}
      <section className="phonebook-work-section" aria-label="Work info" data-fill-section="Work info">
        <SectionTitle>
          <span className="phonebook-section-icon" aria-hidden="true">💼</span>
          Work info{" "}
          <span className="font-normal text-slate-400">(optional)</span>
          <span className="phonebook-section-hint">· If they work for a company: employer and role</span>
        </SectionTitle>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Company">
            <TextInput
              value={form.company}
              onChange={(e) => setValue("company", e.target.value)}
              placeholder="Company name"
            />
          </Field>
          <Field label="Job title / Designation">
            <TextInput
              value={form.designation}
              onChange={(e) =>
                setValue("designation", e.target.value)
              }
              placeholder="e.g. Sales Manager"
            />
          </Field>
          <Field label="Industry">
            <TextInput
              value={form.industry || ""}
              onChange={(e) => setValue("industry", e.target.value)}
              placeholder="e.g. IT, Travel, Manufacturing"
            />
          </Field>
          <Field label="Department">
            <TextInput
              value={form.department || ""}
              onChange={(e) =>
                setValue("department", e.target.value)
              }
              placeholder="e.g. HR, Sales, Operations"
            />
          </Field>
        </div>
      </section>
      {/* Business ownership: a company this person OWNS - separate blue box */}
      <section
        className="phonebook-details-section phonebook-business-section"
        aria-label="Business ownership details"
        data-fill-section="Business ownership"
      >
        <SectionTitle>
          {/* Company details{" "} */}
          <span className="phonebook-section-icon" aria-hidden="true">🏢</span>
          Business Ownership Details{" "}
          <span className="font-normal text-slate-400">
            (optional)
          </span>
          <span className="phonebook-section-hint">· If they own a business: its registered details</span>
        </SectionTitle>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Company name">
            <TextInput
              value={
                form.companyDetails?.companyName || ""
                // || form.company ||
              }
              onChange={(e) => {
                setCompanyDetail("companyName", e.target.value);
                setValue("companyName", e.target.value);
              }}
              placeholder="Company / registered name"
            />
          </Field>
          <Field label="Legal company name">
            <TextInput
              value={form.companyDetails?.legalName || ""}
              onChange={(e) =>
                setCompanyDetail("legalName", e.target.value)
              }
              placeholder="Registered legal name"
            />
          </Field>
          <Field label="GST number">
            <TextInput
              value={form.companyDetails?.gstNumber || ""}
              onChange={(e) =>
                setCompanyDetail(
                  "gstNumber",
                  e.target.value.toUpperCase(),
                )
              }
              placeholder="15-character GSTIN"
              maxLength={15}
            />
          </Field>
          <Field label="PAN number">
            <TextInput
              value={form.companyDetails?.panNumber || ""}
              onChange={(e) =>
                setCompanyDetail(
                  "panNumber",
                  e.target.value.toUpperCase(),
                )
              }
              placeholder="PAN number"
              maxLength={10}
            />
          </Field>
          <Field label="Company type">
            <SelectInput
              // Always a string: a null value made this select uncontrolled, so it
              // kept the previous contact's company type on "Add contact"
              value={String(form.companyDetails?.companyType ?? "")}
              onChange={(e) =>
                setCompanyDetail("companyType", e.target.value)
              }
            >
              <option value="">Select company type</option>
              {/* {[
                            "Proprietorship",
                            "Partnership",
                            "LLP",
                            "Private Limited",
                            "Public Limited",
                            "Trust / Society",
                            "Other",
                          ].map((x) => (
                            <option key={x}>{x}</option>
                          ))} */}

              {companyType.map((comType) => (
                <option key={comType.id} value={comType.id}>
                  {comType.companyTypeName}
                </option>
              ))}

            </SelectInput>
          </Field>
          <Field label="Company email">
            <TextInput
              type="email"
              value={form.companyDetails?.companyEmail || ""}
              onChange={(e) =>
                setCompanyDetail("companyEmail", e.target.value)
              }
              placeholder="accounts@company.com"
            />
          </Field>
          <Field label="Company phone">
            <TextInput
              value={form.companyDetails?.companyPhone || ""}
              onChange={(e) =>
                setCompanyDetail("companyPhone", e.target.value)
              }
              placeholder="Company contact number"
            />
          </Field>
          <Field label="Website">
            <TextInput
              value={form.companyDetails?.website || ""}
              onChange={(e) =>
                setCompanyDetail("website", e.target.value)
              }
              placeholder="https://example.com"
            />
          </Field>
        </div>
        {/* <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                      <div>
                        <span className="mb-1.5 block text-sm font-medium text-slate-600">
                          Profile photo
                        </span>
                        <div className="flex items-center gap-4">
                          {form.photo ? (
                            <img
                              src={form.photo}
                              alt="Contact profile"
                              className="h-16 w-16 rounded-full border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-400">
                              ＋
                            </div>
                          )}
                          <div className="min-w-0">
                            <TextInput
                              type="file"
                              accept="image/*"
                              onChange={handlePhotoUpload}
                              className="text-xs"
                            />
                            <p className="mt-1 text-xs text-slate-400">
                              Image is stored in this browser with the contact.
                            </p>
                            {form.photo && (
                              <button
                                type="button"
                                onClick={() => setValue("photo", "")}
                                className="mt-1 text-xs font-medium text-red-600"
                              >
                                Remove photo
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div> */}
      </section>
      {/* <section>
                    <SectionTitle>Notes</SectionTitle>
                    <Field label="Additional notes">
                      <textarea
                        rows={3}
                        value={form.notes}
                        onChange={(e) => setValue("notes", e.target.value)}
                        placeholder="Preferences, reminders or other useful details..."
                        className={inputClass}
                      />
                    </Field>
                  </section> */}
      {scrollHint("down")}
    </div>
  );
}
