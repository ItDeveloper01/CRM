import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SectionTitle, TextInput } from "./PhoneBookFields";
import EmergencyContactsGrid from "./EmergencyContactsGrid";
import { validatePhonePair } from "../phoneValidation";

export default function ContactMethodsTab(props) {
  const {
    form, setValue, countries = [], countryLoadError, phoneMatches,
    updatePhoneValue, checkPhoneMatches,
    getFieldError = () => "", emergencyRelations = [], emergencyRelationsError = "",
    updateEmergencyContactValue = () => {}, addEmergencyContact = () => {},
    removeEmergencyContact = () => {}, allowUnchangedLegacyPrimaryPhone = false,
    lockPrimaryNumber = false, // Release V8 · Phone Book access: no EditPrimaryNumber permission
  } = props;
  const [countryQueries, setCountryQueries] = useState({});
  const [countryOpen, setCountryOpen] = useState({});
  const [countryPositions, setCountryPositions] = useState({});
  const [phoneBlurErrors, setPhoneBlurErrors] = useState({});
  // Highlighted option per row, for keyboard navigation (index in the list).
  const [countryActive, setCountryActive] = useState({});
  useEffect(() => {
    setCountryQueries({});
    setCountryOpen({});
    setCountryPositions({});
    setPhoneBlurErrors({});
    setCountryActive({});
  }, [form.id]);
  useEffect(() => {
    const closeCountryOptions = (event) => {
      // Scrolling inside the dialing-code list itself must not close it,
      // otherwise the user can't scroll to pick a country.
      if (event?.target?.closest?.(".phonebook-country-options")) return;
      setCountryOpen({});
    };
    window.addEventListener("scroll", closeCountryOptions, true);
    window.addEventListener("resize", closeCountryOptions);
    return () => {
      window.removeEventListener("scroll", closeCountryOptions, true);
      window.removeEventListener("resize", closeCountryOptions);
    };
  }, []);

  // startIndex: option to highlight first (the saved code when the full list opens)
  const openCountryOptions = (type, input, startIndex = 0, optionsId) => {
    const bounds = input.getBoundingClientRect();
    const width = Math.min(280, window.innerWidth - 16);
    const left = Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8));
    const menuHeight = Math.min(240, window.innerHeight - 16);
    const top = bounds.bottom + menuHeight > window.innerHeight - 8
      ? Math.max(8, bounds.top - menuHeight - 4)
      : bounds.bottom + 4;
    setCountryPositions((current) => ({
      ...current,
      [type]: { top, left, width },
    }));
    setCountryOpen((current) => ({ ...current, [type]: true }));
    setCountryActive((current) => ({ ...current, [type]: startIndex }));
    if (optionsId && startIndex > 0) {
      // scroll the long list so the saved code is in view
      requestAnimationFrame(() => {
        document
          .getElementById(`${optionsId}-option-${startIndex}`)
          ?.scrollIntoView?.({ block: "nearest" });
      });
    }
  };

  // Pick a country for a row (mouse click or Enter key).
  const selectCountry = (type, country) => {
    updatePhoneValue(type, "countryCode", country.mobileCode);
    setPhoneBlurErrors((current) => ({ ...current, [type]: {} }));
    setCountryQueries((current) => ({ ...current, [type]: country.mobileCode }));
    setCountryOpen((current) => ({ ...current, [type]: false }));
  };

  // Keyboard: Up/Down move, Enter picks, Escape closes.
  const handleCountryKeyDown = (event, type, options, optionsId) => {
    const isOpen = !!countryOpen[type];
    const count = options.length;
    const active = Math.min(countryActive[type] ?? 0, Math.max(0, count - 1));

    const moveTo = (index) => {
      setCountryActive((current) => ({ ...current, [type]: index }));
      // keep the highlighted option visible in the scrolling list
      requestAnimationFrame(() => {
        document
          .getElementById(`${optionsId}-option-${index}`)
          ?.scrollIntoView?.({ block: "nearest" });
      });
    };

    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (!isOpen) {
          openCountryOptions(type, event.currentTarget);
          return;
        }
        if (!count) return;
        const step = event.key === "ArrowDown" ? 1 : -1;
        moveTo((active + step + count) % count);
        return;
      }
      case "Enter":
        if (isOpen && count) {
          event.preventDefault(); // don't submit the form
          selectCountry(type, options[active]);
        }
        return;
      case "Escape":
        if (isOpen) {
          event.preventDefault();
          setCountryOpen((current) => ({ ...current, [type]: false }));
        }
        return;
      default:
    }
  };

  const filterCountries = (query) => {
    const availableCountries = countries || [];
    const trimmedQuery = query.trim();
    // Full list (no 20-item cap) so every code can be reached by scrolling
    if (!trimmedQuery) return availableCountries;

    if (/^[+\d\s()-]+$/.test(trimmedQuery)) {
      const digits = trimmedQuery.replace(/\D/g, "");
      const exactMatches = availableCountries.filter(
        (country) => (country.mobileCode || "").replace(/\D/g, "") === digits,
      );
      const matches = exactMatches.length
        ? exactMatches
        : availableCountries.filter((country) =>
          (country.mobileCode || "").replace(/\D/g, "").startsWith(digits),
        );
      return matches
        .sort((a, b) => {
          const aIsUS = /united states|usa/i.test(a.countryName || "");
          const bIsUS = /united states|usa/i.test(b.countryName || "");
          return Number(bIsUS) - Number(aIsUS) ||
            (a.countryName || "").localeCompare(b.countryName || "");
        });
    }

    const normalizedQuery = trimmedQuery.toLowerCase();
    return availableCountries
      .filter((country) =>
        country.countryName?.toLowerCase().includes(normalizedQuery) ||
        country.countryCode?.toLowerCase().includes(normalizedQuery) ||
        country.mobileCode?.toLowerCase().includes(normalizedQuery),
      );
  };

  const rows = [
    { type: "Primary", code: "PRIMARY" },
    { type: "Secondary", code: "SECONDARY" },
    { type: "Work", code: "WORK" },
    { type: "Office", code: "OFFICE" },
    { type: "Other", code: "OTHER" },
  ];

  const updateValue = (collection, type, field, value) => {
    const items = form[collection] || [];
    const current = items.find((item) => item.type === type) || { type };
    setValue(collection, [
      ...items.filter((item) => item.type !== type),
      { ...current, [field]: value },
    ]);
  };

  const validatePhone = (type) => {
    const phone = form.phones?.find((item) => item.type === type) || {};
    const countryCodeField = type === "Primary"
      ? "primaryCountryCode"
      : `phoneCountryCode-${type}`;
    const phoneField = type === "Primary"
      ? "primaryPhone"
      : `phoneNumber-${type}`;
    const result = validatePhonePair(phone.countryCode, phone.number, {
      countryCodeField,
      phoneField,
      allowUnchangedLegacyPhoneWithoutCode:
        type === "Primary" && allowUnchangedLegacyPrimaryPhone,
    });
    setPhoneBlurErrors((current) => ({
      ...current,
      [type]: result.valid ? {} : { [result.field]: result.message },
    }));
  };

  return (
    <section>
      <SectionTitle hint="Primary country code and phone are mandatory. For other rows, enter both or leave both empty.">
        Phone numbers and email addresses
      </SectionTitle>
      <div className="phonebook-contact-grid-wrap">
        <table className="phonebook-contact-grid">
          <thead>
            <tr>
              <th scope="col">Type</th>
              <th scope="col">Dialing code</th>
              <th scope="col">Phone</th>
              <th scope="col">WhatsApp</th>
              <th scope="col">Email</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ type, code }) => {
              const phone = form.phones?.find((item) => item.type === type) || {};
              const email = form.emails?.find((item) => item.type === type) || {};
              const selectedCountry = countries.find(
                (country) => country.mobileCode === phone.countryCode,
              );
              const matches = phoneMatches?.[type] || [];
              const countryOptionsId = `phonebook-country-options-${code.toLowerCase()}`;
              // Box still shows the saved code (not a new search): list every country,
              // like the Emergency contacts picker. Typing filters as before.
              const countryQuery = countryQueries[type] ?? phone.countryCode ?? "";
              const showAllCountries =
                countryQuery.trim() === String(phone.countryCode ?? "").trim();
              const filteredCountries = filterCountries(showAllCountries ? "" : countryQuery);
              const activeCountryIndex = Math.min(
                countryActive[type] ?? 0,
                Math.max(0, filteredCountries.length - 1),
              );
              const countryCodeField = type === "Primary"
                ? "primaryCountryCode"
                : `phoneCountryCode-${type}`;
              const phoneField = type === "Primary"
                ? "primaryPhone"
                : `phoneNumber-${type}`;
              const countryCodeError = getFieldError(countryCodeField) ||
                phoneBlurErrors[type]?.[countryCodeField];
              const phoneError = getFieldError(phoneField) ||
                phoneBlurErrors[type]?.[phoneField];
              const isLockedPrimary = type === "Primary" && lockPrimaryNumber;
              const lockedTitle = isLockedPrimary
                ? "Only a SuperAdmin can change the primary mobile number"
                : undefined;

              return (
                <tr key={code}>
                  <th scope="row">
                    {type}
                    {type === "Primary" && (
                      <span
                        className="phonebook-required-star"
                        title="Country code and phone are mandatory"
                      >
                        {" "}*
                      </span>
                    )}
                  </th>
                  <td>
                    <div className="phonebook-country-cell">
                      <div className="phonebook-country-picker">
                        <input
                          type="text"
                          role="combobox"
                          aria-autocomplete="list"
                          disabled={isLockedPrimary}
                          title={lockedTitle}
                          aria-controls={countryOptionsId}
                          aria-expanded={!!countryOpen[type]}
                          aria-activedescendant={
                            countryOpen[type] && filteredCountries.length
                              ? `${countryOptionsId}-option-${activeCountryIndex}`
                              : undefined
                          }
                          aria-label={`${type} dialing code (search by country or code)`}
                          aria-required={type === "Primary" ? "true" : undefined}
                          aria-invalid={Boolean(countryCodeError)}
                          className={`phonebook-contact-country-select ${
                            countryCodeError ? "phonebook-input-invalid" : ""
                          }`}
                          placeholder="Code"
                          value={countryQueries[type] ?? phone.countryCode ?? ""}
                          onFocus={(event) => {
                            setCountryQueries((current) => ({
                              ...current,
                              [type]: current[type] ?? phone.countryCode ?? "",
                            }));
                            const savedIndex = showAllCountries
                              ? countries.findIndex(
                                (country) => country.mobileCode === phone.countryCode,
                              )
                              : -1;
                            openCountryOptions(
                              type,
                              event.currentTarget,
                              Math.max(0, savedIndex),
                              countryOptionsId,
                            );
                          }}
                          onChange={(event) => {
                            setCountryQueries((current) => ({
                              ...current,
                              [type]: event.target.value,
                            }));
                            setCountryOpen((current) => ({ ...current, [type]: true }));
                            // typing highlights the first match again
                            setCountryActive((current) => ({ ...current, [type]: 0 }));
                          }}
                          onKeyDown={(event) =>
                            handleCountryKeyDown(event, type, filteredCountries, countryOptionsId)
                          }
                          onBlur={() => {
                            setCountryOpen((current) => ({ ...current, [type]: false }));
                            setCountryQueries((current) => ({
                              ...current,
                              [type]: phone.countryCode || "",
                            }));
                            validatePhone(type);
                          }}
                        />
                        {phone.countryCode && (
                          <button
                            type="button"
                            className="phonebook-country-clear"
                            aria-label={`Clear ${type} dialing code`}
                            title="Clear country code"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              updatePhoneValue(type, "countryCode", null);
                              setCountryQueries((current) => ({ ...current, [type]: "" }));
                              setCountryOpen((current) => ({ ...current, [type]: false }));
                              setPhoneBlurErrors((current) => ({
                                ...current,
                                [type]: {},
                              }));
                            }}
                          >
                            ×
                          </button>
                        )}
                        {countryOpen[type] && countryPositions[type] && createPortal(
                          <div
                            className="phonebook-country-options"
                            id={countryOptionsId}
                            role="listbox"
                            // Keep focus in the input when the scrollbar is
                            // dragged, so the list doesn't close on blur.
                            onMouseDown={(event) => event.preventDefault()}
                            style={{
                              top: countryPositions[type].top,
                              left: countryPositions[type].left,
                              width: countryPositions[type].width,
                            }}
                          >
                            {filteredCountries.map((country, index) => (
                              <button
                                key={`${country.countryName}-${country.mobileCode}-${country.countryCode}`}
                                id={`${countryOptionsId}-option-${index}`}
                                type="button"
                                role="option"
                                tabIndex={-1}
                                aria-selected={phone.countryCode === country.mobileCode}
                                data-active={index === activeCountryIndex ? "true" : undefined}
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseEnter={() =>
                                  setCountryActive((current) => ({ ...current, [type]: index }))
                                }
                                onClick={() => selectCountry(type, country)}
                              >
                                <span>{country.countryName}</span>
                                <span>{country.mobileCode}</span>
                              </button>
                            ))}
                            {filteredCountries.length === 0 && (
                              <span className="phonebook-country-no-results">
                                No matching countries
                              </span>
                            )}
                          </div>,
                          document.body,
                        )}
                      </div>
                      {selectedCountry && (
                        <span className="phonebook-country-name">
                          {selectedCountry.countryName}
                        </span>
                      )}
                      {countryCodeError && (
                        <span className="phonebook-contact-inline-error" role="alert">
                          {countryCodeError}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <TextInput
                      type="tel"
                      aria-label={`${type} phone number`}
                      aria-required={type === "Primary" ? "true" : undefined}
                      aria-invalid={Boolean(phoneError)}
                      className={phoneError ? "phonebook-input-invalid" : ""}
                      inputMode="numeric"
                      disabled={isLockedPrimary}
                      title={lockedTitle}
                      value={phone.number || ""}
                      onChange={(event) =>
                        // Digits only: letters, spaces and symbols are dropped (typed or pasted)
                        updatePhoneValue(type, "number", event.target.value.replace(/\D/g, ""))
                      }
                      onBlur={() => {
                        validatePhone(type);
                        checkPhoneMatches(type);
                      }}
                      maxLength={20}
                    />
                    {phoneError && (
                      <span className="phonebook-contact-inline-error" role="alert">
                        {phoneError}
                      </span>
                    )}
                    {isLockedPrimary && (
                      <span className="block text-xs text-slate-500 mt-1">
                        Only a SuperAdmin can change this number.
                      </span>
                    )}
                    {matches.length > 0 && (
                      <ul className="phonebook-phone-match-warning">
                        {matches.map((match) => (
                          <li key={`${match.leadId}-${match.matchedOn}`}>
                            This number is also used by {match.fullName}
                            {match.matchedOn ? ` (${match.matchedOn})` : ""}.
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>
                    <label className="phonebook-contact-grid-checkbox">
                      <input
                        type="checkbox"
                        aria-label={`${type} phone is WhatsApp`}
                        checked={Boolean(phone.whatsapp)}
                        onChange={(event) =>
                          updatePhoneValue(type, "whatsapp", event.target.checked)
                        }
                      />
                    </label>
                  </td>
                  <td>
                    <TextInput
                      type="email"
                      aria-label={`${type} email address`}
                      value={email.email || ""}
                      onChange={(event) =>
                        updateValue("emails", type, "email", event.target.value)
                      }
                      maxLength={200}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {countryLoadError && (
        <p className="phonebook-field-error" role="alert">{countryLoadError}</p>
      )}
      {getFieldError("phoneNumbers") && (
        <p className="phonebook-field-error" role="alert">
          {getFieldError("phoneNumbers")}
        </p>
      )}
      <EmergencyContactsGrid
        rows={form.emergencyContacts || []}
        countries={countries}
        relations={emergencyRelations}
        relationsError={emergencyRelationsError}
        updateValue={updateEmergencyContactValue}
        addRow={addEmergencyContact}
        removeRow={removeEmergencyContact}
        getFieldError={getFieldError}
      />
    </section>
  );
}
