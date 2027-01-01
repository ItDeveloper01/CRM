// Release V9 · Pax ages (2026-12-26): age of every child and date of birth of every infant.
// Required for FIT International, optional for the other holiday types.
// The API checks the same rules in Services/PaxAgeRules.cs.
import dayjs from "dayjs";

// Under 2 is an infant, 18 and over is an adult
export const MIN_CHILD_AGE = 2;
export const MAX_CHILD_AGE = 17;

const resize = (list, count, makeEmpty) =>
  Array.from({ length: Math.max(0, Number(count) || 0) }, (_, i) => list[i] || makeEmpty());

// One record per child, "with bed" first, as many as the counts say
export const getPaxChildren = (pax) => {
  const saved = pax?.children || [];
  return [
    ...resize(saved.filter((c) => c.withBed), pax?.noOfChildrenWithBed, () => ({ withBed: true, age: null })),
    ...resize(saved.filter((c) => !c.withBed), pax?.noOfChildrenWithoutBed, () => ({ withBed: false, age: null })),
  ];
};

export const getPaxInfants = (pax) =>
  resize(pax?.infantDetails || [], pax?.infants, () => ({ dateOfBirth: null }));

// "1y 3m", "5m" or "12d" on the given day; "" when the date is missing or later than that day
export const getInfantAgeText = (dateOfBirth, onDate = dayjs()) => {
  const birth = dateOfBirth ? dayjs(dateOfBirth) : null;
  const day = dayjs(onDate);
  if (!birth?.isValid() || !day.isValid() || birth.isAfter(day, "day")) return "";
  const months = day.diff(birth, "month");
  if (months === 0) return `${day.diff(birth, "day")}d`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years && `${years}y`, rest && `${rest}m`].filter(Boolean).join(" ");
};

// Airlines and hotels go by the age on the travel date (YYYY-MM-DD); today when it is not known yet
export const isInfantTooOld = (dateOfBirth, travelDate) => {
  if (!dateOfBirth) return false;
  const day = travelDate && dayjs(travelDate).isValid() ? dayjs(travelDate) : dayjs();
  return day.diff(dayjs(dateOfBirth), "year") >= MIN_CHILD_AGE;
};

// Returns { children: { [index]: message }, infants: { [index]: message } }, or null when all is well
export const validatePaxAges = (pax, isRequired) => {
  const children = {};
  const infants = {};

  getPaxChildren(pax).forEach(({ age }, index) => {
    if (age === null || age === undefined || age === "") {
      if (isRequired) children[index] = "Age is required.";
    } else if (age < MIN_CHILD_AGE || age > MAX_CHILD_AGE) {
      children[index] = `Age must be ${MIN_CHILD_AGE} to ${MAX_CHILD_AGE}.`;
    }
  });

  getPaxInfants(pax).forEach(({ dateOfBirth }, index) => {
    if (!dateOfBirth) {
      if (isRequired) infants[index] = "DOB is required.";
    } else if (dayjs(dateOfBirth).isAfter(dayjs(), "day")) {
      infants[index] = "Date of birth cannot be in the future.";
    } else if (dayjs().diff(dayjs(dateOfBirth), "year") > MAX_CHILD_AGE) {
      infants[index] = "Check the date: this person is an adult.";
    }
  });

  return Object.keys(children).length || Object.keys(infants).length ? { children, infants } : null;
};
