import React from "react";
import dayjs from "dayjs";
import {
  MIN_CHILD_AGE, MAX_CHILD_AGE, getInfantAgeText, isInfantTooOld,
} from "../../Validations/PaxAgeValidation";

// Release V9 · Pax ages (2026-12-26): the age / birth date fields shown beside each count in PAX Details

const AGES = Array.from({ length: MAX_CHILD_AGE - MIN_CHILD_AGE + 1 }, (_, i) => MIN_CHILD_AGE + i);

const fieldClass = (hasError) =>
  `w-full h-9 sm:h-8 rounded-md border bg-white px-2 text-sm outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-700 ${
    hasError ? "border-red-400 focus:ring-red-100" : "border-gray-300 focus:border-blue-400 focus:ring-blue-100"
  }`;

const requiredStar = <span aria-hidden="true" className="text-red-500 font-semibold">*</span>;
// keeps the room of the star, so boxes stay the same width once filled
const starSpace = <span aria-hidden="true" className="invisible font-semibold">*</span>;

// children: [{ withBed, age }] of one row; errors: { [index]: message }
export function ChildAges({ idPrefix, groupLabel, children, errors, isRequired, isViewMode, onChange }) {
  return children.map((child, index) => {
    const id = `${idPrefix}-${index}`;
    const error = errors[index];
    return (
      <div key={id} className="min-w-0 sm:w-28">
        <div className="flex items-center gap-1">
          <select
            id={id}
            aria-required={Boolean(isRequired)}
            aria-label={`${groupLabel} ${index + 1}: age`}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            disabled={isViewMode}
            value={child.age ?? ""}
            onChange={(e) => onChange(index, Number(e.target.value) || null)}
            className={fieldClass(error)}
          >
            <option value="">Age</option>
            {AGES.map((age) => (
              <option key={age} value={age}>{age} years</option>
            ))}
          </select>
          {/* beside the list: a star inside an option cannot have its own colour */}
          {isRequired && (child.age ? starSpace : requiredStar)}
        </div>
        {error && <p id={`${id}-error`} className="text-red-600 text-xs mt-0.5">{error}</p>}
      </div>
    );
  });
}

// infants: [{ dateOfBirth }]; errors: { [index]: message }
export function InfantBirthDates({ idPrefix, infants, errors, isRequired, isViewMode, travelDate, onChange }) {
  return infants.map((infant, index) => {
    const id = `${idPrefix}-${index}`;
    const error = errors[index];
    const age = getInfantAgeText(infant.dateOfBirth);
    return (
      <div key={id} className="min-w-0 sm:w-[7.6rem]">
        <input
          id={id}
          type="date"
          aria-required={Boolean(isRequired)}
          aria-label={`Infant ${index + 1}: date of birth`}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-note`}
          disabled={isViewMode}
          max={dayjs().format("YYYY-MM-DD")}
          value={infant.dateOfBirth || ""}
          onChange={(e) => onChange(index, e.target.value || null)}
          className={`${fieldClass(error)} max-sm:px-1 max-sm:text-xs`}
        />
        <div id={`${id}-note`} className="text-xs mt-0.5">
          <p className="text-gray-600">
            <label htmlFor={id} className="font-medium text-gray-700">Infant {index + 1}</label>
            {age && !error ? ` · ${age}` : (!infant.dateOfBirth && isRequired && <> {requiredStar}</>)}
          </p>
          {error && <p className="text-red-600">{error}</p>}
          {!error && isInfantTooOld(infant.dateOfBirth, travelDate) && (
            <p className="text-amber-700">
              Will be {MIN_CHILD_AGE}+ on travel date
            </p>
          )}
        </div>
      </div>
    );
  });
}
