
// import dayjs from "dayjs";
// import { getEmptyHolidayServiceObj } from "./HolidayServicesModel";







// // ======================================================
// // HOLIDAY ITINERARY MODEL
// // ======================================================

// export const HolidayItineraryModel = {

//     itineraryID: null,

//     itineraryName: "",

//     startCity: "",

//     endCity: "",

//     duration: "",

//     startDate: "",

//     endDate: "",

//     totalDays: 0,

//     totalNights: 0,

//     packageType: "",

//     status: "",

//     notes: "",

//     // 🔥 ARRAY OF ITINERARY DAY MODEL
//     schedule: [
//         getEmptyItineraryDayObj()
//     ]
// };

// export const getEmptyHolidayItineraryObj = () => {

//     return structuredClone(HolidayItineraryModel);
// };

// // ======================================================
// // ITINERARY DAY MODEL
// // ======================================================

// export const ItineraryDayModel = {

//     day: 1,

//     title: "",

//     details: "",

//     city: "",

//     hotelName: "",

//     mealsIncluded: [],

//     activities: [],

//     transportMode: "",

//     sightseeingIncluded: false
// };

// export const getEmptyItineraryDayObj = () => {

//     return structuredClone(ItineraryDayModel);
// };

// // ======================================================
// // PACKAGE PREFERENCE MODEL
// // ======================================================

// export const PackagePreferenceModel = {

//     packagePreferenceID: null,

//     // ==========================================
//     // TRAVEL DATES
//     // ==========================================

//     fromDate: "",

//     toDate: "",

//     duration: "",

//     isFlexibleDates: false,

//     flexibleDays: 0,

//     // ==========================================
//     // BUDGET
//     // ==========================================

//     budget: 0,

//     currency: "INR",

//     // ==========================================
//     // HOTEL & MEAL
//     // ==========================================

//     hotelCategory: "",

//     mealPlan: "",

//     // ==========================================
//     // TRIP INFO
//     // ==========================================

//     tripDescription: "",

//     departureCity: "",

//     destinations: "",

//     // ==========================================
//     // EXTRA
//     // ==========================================

//     notes: ""
// };

// export const getEmptyPackagePreferenceObj = () => {

//     return structuredClone(PackagePreferenceModel);
// };


// export const HolidayLeadObject = {

//     // =====================================================
//     // BASIC
//     // =====================================================

//     holidayLeadID: null,

//     leadType: "",          // FIT / GIT
//     tripType: "",          // Domestic / International
//     status: "",

//     // =====================================================
//     // PAX
//     // =====================================================

    

//         NoOfAdults: 4,
//         NoOfChildren: 0,
//         NoOfInfants: 2,

//         IsSeniorCitizen: false,

//         IsDifferentAbled: false,

//         DisabilitySelected: null,

//     // =====================================================
//     // SERVICES
//     // =====================================================

//     services: [ getEmptyHolidayServiceObj() ],


//     // =====================================================
//     // ITINERARIES
//     // =====================================================

//     itineraries: [
//        getEmptyHolidayItineraryObj()
//     ],

//     // =====================================================
//     // PACKAGE PREFERENCES
//     // =====================================================

//     packages: [
//         getEmptyPackagePreferenceObj()
//     ],

//     // =====================================================
//     // PASSPORT / VISA
//     // =====================================================

//     passportDetails: {

//         passportNo: "",
//         passportExpiry: "",

//         visaRequired: false,
//         visaStatus: "",

//         insuranceRequired: false
//     },

//     // =====================================================
//     // SPECIAL REQUIREMENTS
//     // =====================================================

//     specialRequirements: [],

//     // =====================================================
//     // PRICING
//     // =====================================================

    

//         quoteAmount: 10000,

//         discountAmount: 2198,

//         finalAmount: 7802,
    

//     // =====================================================
//     // REMARKS
//     // =====================================================

//     quoteGiven: "",

//     notes: "",

//     // =====================================================
//     // AUDIT
//     // =====================================================

//     createdBy_UserID: null,
//     assignee_UserID: null,
//     updatedBy_UserID: null,

//     createdAt: null,
//     updatedAt: null
// };

// // =====================================================
// // EMPTY OBJECT
// // =====================================================

// export const getEmptyHolidayLeadObj = () => {

//     return {

//         ...structuredClone(HolidayLeadObject),

//         createdAt: dayjs().toISOString(),

//         updatedAt: dayjs().toISOString()
//     };
// };

import dayjs from "dayjs";
import { getEmptyHolidayServiceObj } from "./HolidayServicesModel";
import {getEmptyPassportDetailsObj} from "./PassportDetailsModel";
import { PaxDetails } from "../HolidaysScreens/Others/PaxDetails";


export const getEmptyPaxDetailsObj = () => {
  return {
    noOfAdults: 0,
    noOfExtraAdults: 0,

    noOfChildrenWithBed: 0,
    noOfChildrenWithoutBed: 0,

    infants: 0,

    // Release V9 · Pax ages
    children: [],       // { withBed, age }
    infantDetails: [],  // { dateOfBirth: "YYYY-MM-DD" }

    noOfRooms: 1,

    RoomType: 0,
    HotelType: 0,

    isSeniorCitizen : false,

   isDifferentAbled : false,

    DisabilityType: 0,

    totalPax: 0
  };
};
// ======================================================
// ITINERARY DAY MODEL
// ======================================================

export const ItineraryDayModel = {

    day: 1,

    title: "",

    details: "",

    city: "",

    hotelName: "",

    mealsIncluded: [],

    activities: [],

    transportMode: "",

    sightseeingIncluded: false
};

export const getEmptyItineraryDayObj = () => {

    return structuredClone(ItineraryDayModel);
};

// ======================================================
// HOLIDAY ITINERARY MODEL
// ======================================================


export const HolidayScheduleModel = {

    day: 0,

    title: "",

    details: ""

};


export const HolidayItineraryModel = {

    itineraryID: null,

    itineraryName: "",

    startCity: "",

    endCity: "",

    duration: "",

    startDate: "",

    endDate: "",

    totalDays: 0,

    totalNights: 0,

    packageType: "",

    status: "",

    notes: "",

    // 🔥 MULTIPLE DAY SCHEDULES
    schedule: []
};


export const getEmptyHolidayScheduleObj = () => {
    
     return structuredClone(HolidayScheduleModel);

};

export const getEmptyHolidayItineraryObj = () => {

    return structuredClone(HolidayItineraryModel);
};

// ======================================================
// PACKAGE PREFERENCE MODEL
// ======================================================

export const PackagePreferenceModel = {

    packagePreferenceID: null,

    // ==========================================
    // TRAVEL DATES
    // ==========================================

    fromDate: "",

    toDate: "",

    duration: "",

    isFlexibleDates: false,

    flexibleDays: 0,

    budgetPreference: null,
    // ==========================================
    // BUDGET
    // ==========================================

    tripBudget: "",

    // currency: "INR",

    // ==========================================
    // HOTEL & MEAL
    // ==========================================

    hotelCategory: null,

    mealPlan: null,

    //===========================================
    //Vehicle Details
    //===========================================
    vehicleType : null,

    // ==========================================
    // TRIP INFO
    // ==========================================

    tripDescription: "",

    arrivalCity: "",

    departureCity: "",

    destinations: "",

    // ==========================================
    // EXTRA
    // ==========================================

    sketchItinerary: ""
};

export const getEmptyPackagePreferenceObj = () => {

    return structuredClone(PackagePreferenceModel);
};

// ======================================================
// PASSPORT / VISA MODEL
// ======================================================


// ======================================================
// HOLIDAY LEAD MODEL
// ======================================================

export const HolidayLeadObject = {

    // =====================================================
    // BASIC
    // =====================================================

    holidayLeadID: null,

    leadType: "",          // FIT / GIT

    tripType: "",          // Domestic / International

    status: "",

    requestedDestinations: "", // New field for preferred destinations

    preferredTravelDate:null, // New field for preferred travel date

    preferredTravelDateFlexibilityDays:null, // New field for travel date flexibility in days

    fITDomRequestForQuotation:false, // Quote requested with this save, FIT Domestic or International

    quoteChangeNote: "", // Release V9 · FIT quote requests: what changed since the last request

    ftNumber: "", // Release V9 · FIT quote requests: given by the server, e.g. FT122026001

    // =====================================================
    // PAX
    // =====================================================

    paxDetails: getEmptyPaxDetailsObj(),

    // =====================================================
    // SERVICES
    // =====================================================

    services: null,

    // =====================================================
    // ITINERARIES
    // =====================================================

    itineraries: [],

    selectedGITItinerariesForEdit:null,

    // =====================================================
    // PACKAGE PREFERENCES
    // =====================================================

    packages: [],

    // =====================================================
    // PASSPORT / VISA
    // =====================================================

    passportDetails: getEmptyPassportDetailsObj(),

    // =====================================================
    // SPECIAL REQUIREMENTS
    // =====================================================

    specialRequirements: [],

    // =====================================================
    // PRICING
    // =====================================================

    quoteAmount: 0,

    discountAmount: 0,

    finalAmount: 0,

    // =====================================================
    // REMARKS
    // =====================================================

    quoteGiven: "",

    notes: "",

    // =====================================================
    // AUDIT
    // =====================================================

    createdBy_UserID: null,

    assignee_UserID: null,

    updatedBy_UserID: null,

    createdAt: null,

    updatedAt: null
};

// =====================================================
// EMPTY OBJECT
// =====================================================

export const getEmptyHolidayLeadObj = () => {

    return {

        ...structuredClone(HolidayLeadObject),

        createdAt: dayjs().toISOString(),

        updatedAt: dayjs().toISOString()
    };
};

// ======================================================
// DATE CONVERSION
// ======================================================

export const formatHolidayDateForApi = (date) => {
    if (!date) return null;

    // Already in API format
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return date;
    }

    // Convert DD-MM-YYYY → YYYY-MM-DD
    const [day, month, year] = date.split("-");

    if (!day || !month || !year) return null;

    return `${year}-${month}-${day}`;
};

export const formatHolidayDateForDisplay = (date) => {
    if (!date) return "";

    // Convert YYYY-MM-DD → DD-MM-YYYY
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        const [year, month, day] = date.split("-");

        return `${day}-${month}-${year}`;
    }

    return date;
};