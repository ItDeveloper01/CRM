import React, { useState, useEffect } from "react";
import { getEmptyPaxDetailsObj } from "../../Model/HolidayLeadObj";
import axios from "axios";
import config from "../../config";
import { ChildAges, InfantBirthDates } from "./PaxAges";
import {
  MIN_CHILD_AGE, MAX_CHILD_AGE, getPaxChildren, getPaxInfants, validatePaxAges,
} from "../../Validations/PaxAgeValidation";

const MAX_COUNT = 99;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const inlineLabel = "text-sm text-gray-700 whitespace-nowrap";
const selectClass =
  "w-full h-9 sm:h-8 rounded-md border border-gray-300 bg-white px-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-50 disabled:text-gray-700";
const stepButtonClass =
  "w-9 sm:w-7 h-full shrink-0 text-lg leading-none text-gray-700 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 disabled:text-gray-300 disabled:hover:bg-transparent";

// − number + : the number can also be typed
function CountStepper({ id, label, value, onChange, isViewMode }) {
  const count = Number(value) || 0;
  const setCount = (next) => onChange(Math.min(MAX_COUNT, Math.max(0, next)));
  return (
    <div className="inline-flex shrink-0 items-center h-9 sm:h-8 rounded-md border border-gray-300 bg-white overflow-hidden">
      <button type="button" aria-label={`Fewer: ${label}`} disabled={isViewMode || count === 0}
        onClick={() => setCount(count - 1)} className={stepButtonClass}>−</button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={isViewMode}
        value={count}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setCount(Number(e.target.value.replace(/\D/g, "")) || 0)}
        className="w-9 sm:w-8 h-full text-center text-sm font-semibold bg-transparent outline-none focus:bg-blue-50"
      />
      <button type="button" aria-label={`More: ${label}`} disabled={isViewMode || count === MAX_COUNT}
        onClick={() => setCount(count + 1)} className={stepButtonClass}>+</button>
    </div>
  );
}

function CountLabel({ id, label, hint }) {
  return (
    <label htmlFor={id} className="min-w-0 leading-tight sm:leading-8">
      <span className="block sm:inline text-sm font-medium text-gray-800">{label}</span>{" "}
      <span className="text-xs text-gray-500 whitespace-nowrap">{hint}</span>
    </label>
  );
}

// One traveller type: name, count, and its ages beside it (below it on phones)
function TravellerRow({ id, label, hint, value, onChange, isViewMode, children }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[200px_auto_minmax(0,1fr)] gap-x-3 sm:gap-x-4 gap-y-2 items-center sm:items-start px-3 sm:px-4 py-2 sm:py-1 border-t border-gray-100">
      <CountLabel id={id} label={label} hint={hint} />
      <CountStepper id={id} label={label} value={value} onChange={onChange} isViewMode={isViewMode} />
      {Number(value) > 0 && children && (
        <div className="col-span-2 sm:col-span-1 min-w-0 grid grid-cols-[repeat(auto-fill,minmax(6.1rem,1fr))] sm:flex sm:flex-wrap gap-2">{children}</div>
      )}
    </div>
  );
}

// ✅ NEW: PAX Component (isolated & reusable)
// agesError: set by the form when a save was refused because of the ages (Release V9)
export function PaxDetails({ holidayLeadObj, setHolidayLeadObj, isViewMode, areAgesRequired, agesError, travelDate }) {

  // ======================
  // 🔥 MOCK API LAYER (same file)
  // ======================
  const getRoomTypesAPI = async () => {
    const response = await axios.get(
      config.apiUrl + "/MasterData/GetRoomTypeList"
    );

    return (response.data || []).map(item => ({
      id: item.id,
      name: item.roomType
    }));
  };

  const getHotelTypesAPI = async () => {
    const response = await axios.get(
      config.apiUrl + "/MasterData/GetHotelTypeList"
    );

    return (response.data || []).map(item => ({
      id: item.id,
      name: item.hotelType
    }));
  };

  const getDisabilityTypesAPI = async () => {
    const response = await axios.get(
      config.apiUrl + "/MasterData/GetDisabilityTypeList"
    );

    return (response.data || []).map(item => ({
      id: item.id,
      name: item.disabilityType
    }));
  };

  const [isPaxOpen, setIsPaxOpen] = useState(true);

  useEffect(() => {
    if (agesError) setIsPaxOpen(true); // the messages must be visible
  }, [agesError]);

  // ======================
  // 🔥 DROPDOWN STATES (NEW)
  // ======================
  const [roomTypes, setRoomTypes] = useState([]);
  const [hotelTypes, setHotelTypes] = useState([]);
  const [disabilityTypes, setDisabilityTypes] = useState([]);

  // ======================
  // 🔥 LOAD DROPDOWNS FROM API
  // ======================
 useEffect(() => {
  let isMounted = true;

  const loadDropdowns = async () => {
    try {
      const [ rooms, hotels, disabilities,] = await Promise.all([
                                                  getRoomTypesAPI(),
                                                  getHotelTypesAPI(),
                                                  getDisabilityTypesAPI(),
                                                ]);

      if (!isMounted) return;

      setRoomTypes(rooms);
      setHotelTypes(hotels);
      setDisabilityTypes(disabilities);
    } catch (error) {
      if (!isMounted) return;

      console.error("Error loading pax dropdowns", error);
      setDisabilityTypes([]);
    }
  };

  loadDropdowns();

  return () => {
    isMounted = false;
  };
}, []);

  // ======================
  // 🔥 Single Source of Truth
  // ======================
  const [paxDetailsObj, setPaxDetailsObj] = useState(
    holidayLeadObj?.paxDetails || getEmptyPaxDetailsObj()
  );

  // ======================
  // 🔥 Derived Count
  // ======================
  const paxCount =
    Number(paxDetailsObj?.noOfAdults || 0) +
    Number(paxDetailsObj?.noOfExtraAdults || 0) +
    Number(paxDetailsObj?.noOfChildrenWithBed || 0) +
    Number(paxDetailsObj?.noOfChildrenWithoutBed || 0) +
    Number(paxDetailsObj?.infants || 0);

  // ======================
  // 🔥 Sync Parent Object
  // ======================
  useEffect(() => {

    setHolidayLeadObj(prev => ({
      ...prev,
      paxDetails: {
        ...paxDetailsObj,
        // exactly one record per child / infant counted; the state keeps the others, so an age is
        // not lost while a count is being retyped
        children: getPaxChildren(paxDetailsObj),
        infantDetails: getPaxInfants(paxDetailsObj),
        totalPax: paxCount
      }
    }));

  }, [paxDetailsObj, paxCount]);

  // ======================
  // 🔥 Common Updater
  // ======================
  const updateField = (key, value) => {

    setPaxDetailsObj(prev => ({
      ...prev,
      [key]: value
    }));

  };

  // ======================
  // Release V9 · Pax ages
  // ======================
  const children = getPaxChildren(paxDetailsObj);
  const childrenWithBed = children.filter((c) => c.withBed);
  const childrenWithoutBed = children.filter((c) => !c.withBed);
  const infants = getPaxInfants(paxDetailsObj);

  // Worked out from what is on screen now, so a message goes away as soon as its field is filled
  const ageErrors = validatePaxAges(paxDetailsObj, areAgesRequired && Boolean(agesError)) || { children: {}, infants: {} };
  // The errors are numbered over all children, "with bed" first
  const withoutBedErrors = childrenWithoutBed.map((_, i) => ageErrors.children[childrenWithBed.length + i]);

  const setChildAge = (position, age) =>
    updateField("children", children.map((c, i) => (i === position ? { ...c, age } : c)));
  const setBirthDate = (position, dateOfBirth) =>
    updateField("infantDetails", infants.map((inf, i) => (i === position ? { ...inf, dateOfBirth } : inf)));

  const adultCount = Number(paxDetailsObj.noOfAdults || 0) + Number(paxDetailsObj.noOfExtraAdults || 0);
  const summary = [
    adultCount > 0 && plural(adultCount, "adult", "adults"),
    children.length > 0 && plural(children.length, "child", "children"),
    infants.length > 0 && plural(infants.length, "infant", "infants"),
  ].filter(Boolean).join(", ");

  const childHint = `${MIN_CHILD_AGE}-${MAX_CHILD_AGE} yrs`;
  const countRow = (key, label, hint, fields) => (
    <TravellerRow
      id={`pax-${key}`}
      label={label}
      hint={hint}
      value={paxDetailsObj[key]}
      onChange={(count) => updateField(key, count)}
      isViewMode={isViewMode}
    >
      {fields}
    </TravellerRow>
  );

  return (
    <div className="mt-4 w-full min-w-0 rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">

      {/* HEADER */}
      <button
        type="button"
        aria-expanded={isPaxOpen}
        onClick={() => setIsPaxOpen((prev) => !prev)}
        className="w-full flex justify-between items-center gap-3 px-3 sm:px-4 py-1.5 bg-gray-100 hover:bg-gray-50 text-left"
      >
        <span className="font-semibold text-sm text-gray-800 shrink-0">PAX Details</span>
        <span className="flex items-center gap-3 min-w-0 text-sm text-gray-600 text-right">
          <span>
            {paxCount > 0 ? <><span className={isPaxOpen ? "hidden sm:inline" : ""}>{summary} · </span><span className="font-semibold text-gray-800">Total {paxCount}</span></> : "No travellers yet"}
          </span>
          <span aria-hidden="true" className="text-xs">{isPaxOpen ? "▲" : "▼"}</span>
        </span>
      </button>

      {/* BODY */}
      <div className={isPaxOpen ? "" : "hidden"}>
        {/* Both adult counts on one row; on phones each name is above its count */}
        <div className="grid grid-cols-2 sm:grid-cols-[200px_auto_minmax(0,1fr)] gap-x-3 sm:gap-x-4 items-start px-3 sm:px-4 py-2 sm:py-1 border-t border-gray-100">
          <div className="flex flex-col items-start gap-1 sm:contents">
            <CountLabel id="pax-noOfAdults" label="Adults" hint={`${MAX_CHILD_AGE + 1}+ yrs`} />
            <CountStepper id="pax-noOfAdults" label="Adults" value={paxDetailsObj.noOfAdults}
              onChange={(count) => updateField("noOfAdults", count)} isViewMode={isViewMode} />
          </div>
          <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-start sm:gap-4">
            <div className="flex w-[110px] sm:contents">
            <CountLabel id="pax-noOfExtraAdults" label="Extra adults" hint="extra bed" />
            </div>
            <CountStepper id="pax-noOfExtraAdults" label="Extra adults" value={paxDetailsObj.noOfExtraAdults}
              onChange={(count) => updateField("noOfExtraAdults", count)} isViewMode={isViewMode} />
          </div>
        </div>
        {countRow("noOfChildrenWithBed", "Child with bed", childHint,
          <ChildAges
            idPrefix="pax-child-with-bed"
            groupLabel="Child with bed"
            children={childrenWithBed}
            errors={ageErrors.children}
            isRequired={areAgesRequired}
            isViewMode={isViewMode}
            onChange={setChildAge}
          />)}
        {countRow("noOfChildrenWithoutBed", "Child without bed", childHint,
          <ChildAges
            idPrefix="pax-child-without-bed"
            groupLabel="Child without bed"
            children={childrenWithoutBed}
            errors={withoutBedErrors}
            isRequired={areAgesRequired}
            isViewMode={isViewMode}
            onChange={(index, age) => setChildAge(childrenWithBed.length + index, age)}
          />)}
        {countRow("infants", "Infants", `under ${MIN_CHILD_AGE} yrs`,
          <InfantBirthDates
            idPrefix="pax-infant-dob"
            infants={infants}
            errors={ageErrors.infants}
            isRequired={areAgesRequired}
            isViewMode={isViewMode}
            travelDate={travelDate}
            onChange={setBirthDate}
          />)}

        {/* ROOMS AND SPECIAL CASES */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] sm:flex sm:flex-wrap items-center gap-x-3 sm:gap-x-5 gap-y-2 sm:gap-y-1.5 border-t border-gray-200 bg-gray-50/60 px-3 sm:px-4 py-2 sm:py-1.5">
          <div className="contents sm:flex items-center gap-2">
            <label htmlFor="pax-rooms" className={inlineLabel}>Rooms</label>
            <div className="flex justify-end"><CountStepper id="pax-rooms" label="Rooms" value={paxDetailsObj.noOfRooms}
              onChange={(count) => updateField("noOfRooms", count)} isViewMode={isViewMode} /></div>
          </div>

          <div className="contents sm:flex items-center gap-2 sm:w-[190px]">
            <label htmlFor="pax-room-type" className={inlineLabel}>Room type</label>
            <select
              id="pax-room-type"
              disabled={isViewMode}
              value={paxDetailsObj.roomType || ""}
              onChange={(e) => updateField("roomType", Number(e.target.value) || null)}
              className={selectClass}
            >
              <option value="">Select</option>
              {roomTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>

          <div className="contents sm:flex items-center gap-2 sm:w-[190px]">
            <label htmlFor="pax-hotel-type" className={inlineLabel}>Hotel type</label>
            <select
              id="pax-hotel-type"
              disabled={isViewMode}
              value={paxDetailsObj.hotelType || ""}
              onChange={(e) => updateField("hotelType", Number(e.target.value) || null)}
              className={selectClass}
            >
              <option value="">Select</option>
              {hotelTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>

          <div className="col-span-2 flex flex-wrap justify-between gap-x-3 sm:contents">
          <label className="flex items-center gap-2 cursor-pointer h-8 text-sm text-gray-700 whitespace-nowrap">
            <input
              type="checkbox"
              disabled={isViewMode}
              checked={Boolean(paxDetailsObj.isSeniorCitizen)}
              onChange={(e) => updateField("isSeniorCitizen", e.target.checked)}
              className="accent-blue-600 h-4 w-4"
            />
            Senior citizen
          </label>

          <label className="flex items-center gap-2 cursor-pointer h-8 text-sm text-gray-700 whitespace-nowrap">
            <input
              type="checkbox"
              disabled={isViewMode}
              checked={Boolean(paxDetailsObj.isDifferentAbled)}
              onChange={(e) => {
                updateField("isDifferentAbled", e.target.checked);
                if (!e.target.checked) updateField("disabilityType", 0);
              }}
              className="accent-blue-600 h-4 w-4"
            />
            Differently abled
          </label>
          </div>

          {paxDetailsObj.isDifferentAbled && (
            <div className="contents sm:flex items-center gap-2 sm:w-[240px]">
              <label htmlFor="pax-disability-type" className={inlineLabel}>Disability type</label>
              <select
                id="pax-disability-type"
                disabled={isViewMode}
                value={paxDetailsObj.disabilityType || ""}
                onChange={(e) => updateField("disabilityType", Number(e.target.value) || 0)}
                className={selectClass}
              >
                <option value="">Select</option>
                {disabilityTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
