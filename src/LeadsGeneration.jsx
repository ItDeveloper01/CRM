
// import PhoneField from './PhoneInput';
import cloneDeep from 'lodash/cloneDeep';
import { useEffect, useState, useMemo } from 'react';
import LeadVisa from './LeadVisa';
import LeadAirTicketing from './LeadAirTicketing';
import axios from "axios";
import React from 'react';
import { getEmptyLeadObj, LeadObj } from "../src/Model/LeadModel";
import config from './config';
import { VISALeadObject } from './Model/VisaLeadModel';
import { getEmptyVisaObj } from "./Model/VisaLeadModel";
import { getEmptyAirTicketObj } from './Model/AirTicketLeadModel';
import { getEmptyCarLeadObj } from './Model/CarLeadModel';
import { validMobileNoLive, validNameLive, validateBeforeSubmit, validEmailLive } from './validations';
import LeadCarRental from './LeadCarRental';
import MessageBox from "./MessageBox";
// import { STATUS_STYLES,COLORS } from './Constants';
import { STATUS_STYLES } from './Constants';
import LeadStatusReason from './LeadStatusReason';

import { mapObject } from './Model/MappingObjectFunction';
import { useGetSessionUser } from "./SessionContext"
//import { ErrorMessages } from './Constants';
//import { LeadStatusOptions } from './Constants';
import * as Constants from './Constants';
import LeadsTableForExistingPhone from './LeadsTableForExistingPhone';
import { useNavigate } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { constant, set } from 'lodash';
import { da, id } from 'intl-tel-input/i18n';
import HistoryCollapse from './HIstoryHover';
import { User, Lock } from 'lucide-react';
import { ViewField, ViewSelect, DateViewField } from './ConstantComponent/ViewComponents';
import { useLocation } from 'react-router-dom';
import { useRef } from 'react';
import { useMessageBox } from "./Notification";
import LeadHolidays from './LeadHolidays';
import { getEmptyHolidayLeadObj } from './Model/HolidayLeadObj';
import { formatHolidayDateForApi, formatHolidayDateForDisplay } from "./Model/HolidayLeadObj";
import { MESSAGE_TYPES } from './Constants';
import { ConsoleLogger } from '@microsoft/signalr/dist/esm/Utils';
import { LoadingOverlay } from "./LeadsSharedTable";
import { MessageType } from '@microsoft/signalr';
import WhatsAppButton from './WhatsApp/WhatsAppButton'; // Release V8 · WhatsApp
import LeadReminderButton from './Reminders/LeadReminderButton'; // Release V8 · Custom reminders
import LeadQuoteRequest from './QuoteRequests/LeadQuoteRequest'; // Release V9 · FIT quote requests
import { useQuoteModule } from './QuoteRequests/quoteModule';
import { canRequestQuote, changeNoteError, leadSavedMessage } from './QuoteRequests/quoteRequestRules';
console.log("LeadHolidays =", LeadHolidays);



export default function LeadsGeneration({ lead, onClose, onSaveSuccess, mode, viewAllLeads = false, isGenerateNewLeadAllowed = true, fullWidth = false, startWithQuoteRequest = false, returnTo = "" }) {
  const [leadObj, setLeadObj] = useState(getEmptyLeadObj());
  const [visadObj, setVisaObj] = useState(getEmptyVisaObj());
  const location = useLocation();
  const reminderState = location.state;
  // Release V8 · Call Outreach: "Create lead" on My calls opens this form with the contact's
  // country code + mobile (and the "Call Outreach" enquiry source), then comes back to My calls.
  const callOutreachPrefill = location.state?.callOutreach || null;
  const afterSaveRoute = returnTo || callOutreachPrefill?.returnTo || "/dashboard";
  const callOutreachCheckDone = useRef(false);
  const { showMessage } = useMessageBox();

  const isCreateMode = mode === "create";
  const isEditMode = mode === "edit";
  const isViewMode = mode === "view";
  const [requestQuoteForFIT, setRequestQuoteForFIT] = useState(startWithQuoteRequest); // Release V9 · ticked from My quote requests
  // Release V9 · FIT quote requests
  const [quoteChangeNote, setQuoteChangeNote] = useState("");
  const [quoteNoteError, setQuoteNoteError] = useState("");
  const [quoteSentCount, setQuoteSentCount] = useState(0);

  console.log("mode value ", mode);

  const renderCount = useRef(0);
  renderCount.current += 1;

  console.log("Render count:", renderCount.current);

  // alert("mode value is : " + mode + " \n  render count is : " + renderCount.current+ " \n viewAllLeads value is : " + viewAllLeads + " \n isGenerateNewLeadAllowed value is : " + isGenerateNewLeadAllowed);

  const [airTicketingdObj, setAirTicketingLeadObj] = useState({
    ...getEmptyAirTicketObj(),
    airTicketType: "Domestic"   // default selected
  });
  const [carLeaddObj, setCarLeadObj] = useState(getEmptyCarLeadObj());

  const [holidayLeadObj, setHolidayLeadObj] = useState(getEmptyHolidayLeadObj());

  // const [airTicketingdObj, setAirTicketingLeadObj] = useState(getEmptyAirTicketObj(), );
  const [statusReason, setStatusReason] = useState(false);     // for status popup
  const [isUpdateMode, setIsUpdateMode] = useState(false);

  const [mobileCountryCode, setMobileCountryCode] = useState([]);
  const [isCodeOpen, setIsCodeOpen] = useState(false);
  const [codeSearch, setCodeSearch] = useState('');
  const codeDropdownRef = useRef(null);
  // const [leadCategoryList, setLeadCategoryList] = useState({});
  const [leadCategoriesByUserIdList, setLeadCategoriesByUserIdList] = useState({});
  const selectedCategory = leadCategoriesByUserIdList?.[leadObj.fK_LeadCategoryID] || "-";
  const [selectedLeadName, setSelectedLeadName] = useState("");
  const [enquirySource, setEnquirySource] = useState([]);
  const selectedEnquirySource =
    enquirySource?.find(s => s.id === leadObj.enquirySource)?.enquirySource || "";
  const [enquiryMode, setEnquiryMode] = useState([]);
  const selectedEnquiryMode =
    enquiryMode?.find(e => e.id === leadObj.enquiryMode)?.enquiryMode || "";

  const [customerType, setCustomerType] = useState([]);
  const selectedCustomerType = customerType?.find(c => c.id === leadObj.customerType)?.customerType || "";
  const [leadStatusMasterList, setleadStatusMasterList] = useState([]);
  const selectedStatus = leadStatusMasterList?.find(s => s.id === leadObj.leadStatus);
  const [formData, setFormData] = useState({});
  // const [submitBtnTxt, setSubmitBtnTxt] = useState('Generate Lead');
  // const [formHeader, setFormHeader] = useState('Lead Generation Form');
  const [formHeader, setFormHeader] = useState('');

  const [countries, setCountries] = useState([]);
  const [countryCode, setCountryCode] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const { user: sessionUser } = useGetSessionUser();
  const [isLeadsForPhoneVisible, setISLeadsForPhoneVisible] = useState(false);
  const [leadsForPhoneNumber, setLeadsForPhoneNumber] = useState([]);
  const [isDashboardLoading, setIsDashboardLoading] = useState(false);
  const navigate = useNavigate();
  const status = leadObj.leadStatus || 1;
  const [statusText, setStatusText] = useState("Open");
  // const { border, ring, bg } = STATUS_STYLES[statusText] || STATUS_STYLES.Open;            //for status border selection
  // Get current status 
  const currentStatusText = leadStatusMasterList.find((s) => s.id == leadObj.leadStatus)?.statusName || "Open";
  //Apply style for status state change 
  const { border, ring, bg } = STATUS_STYLES[currentStatusText] || STATUS_STYLES.Open;
  // const { borderColor, ringColor } = STATUS_STYLES[status];
  const [showPopup, setShowPopup] = useState(false);
  const [popupType, setPopupType] = useState("INFO");
  //Requirment for car rental
  const [requirementType, setRequirementType] = useState("");
  const isUncategorised = lead?.categoryName === "UNCATEGORIZED";  // To disable status if category is not selected
  console.log("Category Name: ", lead?.categoryName);
  const [selectedStatusId, setSelectedStatusId] = useState(null);  //06.01.2026
  const [pendingStatus, setPendingStatus] = useState(null);


  //for Indian City Dropdown through API
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [specialRequirements, setSpecialRequirements] = useState([]);
  const [leadcategory, setleadcategory] = useState({});
  
  //This flag should be configured from config file or env variable. For now, we are hardcoding it to true.
  const  FIT_REQUEST_QUOTE_TO_OPERATION = true;
  // Switched on Admin > Email Configurations. Off: only the email for FIT Domestic, without earlier requests and replies
  const { isOn: isQuoteModuleOn } = useQuoteModule(sessionUser?.token);
  const isFITQuoteAvailable = FIT_REQUEST_QUOTE_TO_OPERATION && canRequestQuote(selectedLeadName, holidayLeadObj, isQuoteModuleOn);
  // The tick counts only while the lead is FIT: it may have been ticked before the holiday type was changed
  const isFITQuoteRequested = isFITQuoteAvailable && requestQuoteForFIT;

  // const enquirySources = [
  //   'Referred by client', 'Repeat Guest', 'Paper Advt', 'Paper Advt-Sakal', 'Paper Advt-Maharashtra Times',
  //   'Paper Advt-Loksatta', 'Paper Advt-Lokmat', 'Paper Advt-TOI', 'Paper Advt-Others', 'Corporate',
  //   'Other', 'Website', 'Social Media'
  // ];
  // const enquiryModes = ['WalkIn', 'Telephonic', 'Email', 'Social Media'];

  const APIURL = config.apiUrl + '/Leads/';
  const LeadCategoryAPI = APIURL + "GetLeadCategoryList";
  const generateLEadAPI = config.apiUrl + "/TempLead/CreateLead";
  const updateLeadApi = config.apiUrl + "/TempLead/UpdateLead";
  const checkDuplicateMobileAPI = config.apiUrl + "/TempLead/CheckDuplicateMobile/";
  const getEnquiryModesListEndPoint = config.apiUrl + '/MasterData/GetEnquiryModesList';
  const getEnquirySourceListEndPoint = config.apiUrl + '/MasterData/GetEnquirySourceList';
  const getCustomerTypeListEndPoint = config.apiUrl + '/MasterData/GetCustomerTypeList';
  const getLeadStatusListMasterEndPoint = config.apiUrl + '/MasterData/GetLeadStatusList';
  const getCityListMasterEndPoint = config.apiUrl + '/MasterData/GetCityList';
  const getLeadCategoriesByUserId = config.apiUrl + '/TempLead/GetCategoriesUserwise';
  // const getCountryListMasterEndPoint = config.apiUrl + '/MasterData/GetCountryList';
  const getMobileCountryCodeListMasterEndPoint = config.apiUrl + '/MasterData/GetCountryList?fields=id,countryName,countryCode,mobileCode';
  const [reminderProcessed, setReminderProcessed] = useState(true);// to track if reminder data has been processed to avoid infinite loop when coming from reminder with duplicate mobile no.
  const holidayRef = useRef(null);
  const reminderRef = useRef(null); // Release V8 · Custom reminders: holds a new lead's reminders until it is saved

  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [isCheckingMobile, setIsCheckingMobile] = useState(false);


  //useEffect(() => {
  const checkDuplicateFromReminder = async () => {

    debugger;
    if (viewAllLeads === true) {
      //setIsUpdateMode(false);
      onMobileChangeFocus(null);
    }

  };

  useEffect(() => {

    //**************************  Fecth Current User    *********************///////////////
    const loggedInUser = sessionStorage.getItem("loggedInUser");
    if (loggedInUser) {
      setCurrentUser(JSON.parse(loggedInUser)); // if stored as object
      console.log("Loggend IN user in Lead generation..", loggedInUser);
    }

    //  Fetch Countries (REST Countries - Replaces broken CountriesNow API)
    // fetch("https://restcountries.com/v3.1/all?fields=name,cca2,flags")
    //   .then((res) => res.json())
    //   .then((data) => {
    //     const formattedCountries = data
    //       .map((country) => ({
    //         name: country.name.common,
    //         value: country.cca2 || country.name.common,
    //         flag: country.flags?.png
    //       }))
    //       .sort((a, b) => a.name.localeCompare(b.name));

    //     setCountries(formattedCountries);
    //   })
    //   .catch((err) => console.error("Error fetching countries:", err));

    // fetchCountries();
    // fetchCityList();     // for City API

  }, []);

  // const fetchCountries = async () => {
  //   try {
  //     debugger;
  //     const response = await axios.get(
  //       getCountryListMasterEndPoint
  //     );
  //     console.log("Fetch Country API endpoint:", getCountryListMasterEndPoint);

  //     const formattedCountries = response.data
  //       .filter(country => country.isActive)
  //       .map(country => ({
  //         id: country.id,
  //         name: country.countryName
  //       }))
  //       .sort((a, b) => a.name.localeCompare(b.name));

  //     setCountries(formattedCountries);

  //     console.log("Countries:", formattedCountries);

  //   } catch (err) {
  //     console.error("Error fetching countries:", err);
  //   }
  // };

  //Commented on 26.10.2026
  // Fetch List of City from API(Self made)
  // const fetchCityList = async () => {
  //   debugger;
  //   const cityList = await axios.get(getCityListMasterEndPoint, {
  //     headers: {
  //       Authorization: `Bearer ${sessionUser.token}`,
  //     },
  //   })
  //     .then((res) => {
  //       console.log('Fetching City List in Lead Generate Page ...', res.data);
  //       setCities(res.data || []);
  //     }
  //     ).catch((err) => {
  //       debugger;
  //       console.error("Failed to fetch City List :", err);
  //       console.error("Failed ......... :", err.response.data);

  //     })
  //     .finally(() => {
  //       // Always executed, regardless of success or error)
  //       console.log('City List Fetch function finished.')
  //       // alert("City List Fetch function finished.");
  //     })

  // }


  const cityAreas = {
    Pune: ["Kothrud", "Karvenagar","Deccan","Viman Nagar","Phursungi","Katraj","Warje","Bavdhan","Baner","Camp","Deccan Gymkhana","Peth Area","Hadapsar","Sinhagad Road","Kondva","Hinjewadi"],
    PCMC:["Sangvi", "Dehu","Nigdi","Bhosari","Chakan","Rajguru Nagar","VisrantWadi","Khadki","Alandi","Pimpri-Chinchwad"],
    Mumbai: ["Andheri", "Borivali", "Dadar", "Bandra", "Kurla"],
    Aurangabad: ["Cidco", "Nirala Bazar", "Garkheda", "Waluj"],
    Kolhapur: ["Shahupuri", "Laxmipuri", "Rajaram Puri"],
    Ahemdabad: ["Maninagar", "Navrangpura", "Satellite", "Bopal"],
    Nashik: ["Panchavati", " Indira Nagar", "Satpur", "CIDCO", "Govind Nagar", "Gangapur Road","College Road","Yeola","Manmad","Dhule","City Center" ],
    Other: ["Other"]
  };

  const mapIncomingVisaToModel = (incomingVisa) => {
    const newVisa = { ...getEmptyVisaObj() }; // start with default model

    // debugger;
    if (!incomingVisa) return newVisa;


    // debugger
    // Map main properties
    newVisa.id = incomingVisa.id || null;
    newVisa.country1 = incomingVisa.country1?.trim() || '';
    newVisa.country2 = incomingVisa.country2?.trim() || '';
    newVisa.country3 = incomingVisa.country3?.trim() || '';
    newVisa.visaType = incomingVisa.visaType?.trim() || '';
    newVisa.travelDate = incomingVisa.travelDate || null;
    newVisa.noOfApplicants = incomingVisa.noOfApplicants || null;
    newVisa.purposeOfTravel = incomingVisa.purposeOfTravel?.trim() || '';
    newVisa.noOfEntries = incomingVisa.noOfEntries?.trim() || '';
    newVisa.travelPlanStatus = incomingVisa.travelPlanStatus?.trim() || '';
    newVisa.hotelBooking = incomingVisa.hotelBooking?.trim() || '';
    newVisa.overseasInsurance = incomingVisa.overseasInsurance?.trim() || '';
    newVisa.passportValidity = incomingVisa.passportValidity?.trim() || '';
    newVisa.airTicketIssuedBy = incomingVisa.airTicketIssuedBy?.trim() || '';
    newVisa.quoteGiven = incomingVisa.quoteGiven?.trim() || '';
    newVisa.notes = incomingVisa.notes || '';
    newVisa.visaCode = incomingVisa.visaCode || null;
    debugger;
    newVisa.assigneeTo_UserID = incomingVisa.assigneeTo_UserID || currentUser?.user?.userId;
    newVisa.createdBy_UserID = incomingVisa.createdBy_UserID || currentUser?.user?.userId;
    newVisa.createdAt = incomingVisa.createdAt || new Date().toISOString();
    newVisa.updatedAt = incomingVisa.updatedAt || new Date().toISOString();
    newVisa.status = incomingVisa.status || 'Open';


    debugger;
    console.log("Mapped Visa Obj....:", newVisa);
    return newVisa;
  };


  const mapIncomingAirTicketToModel = (incomingAirTicketing) => {
    const newAirTicketing = { ...getEmptyAirTicketObj() }; // start with default model

    debugger;
    if (!incomingAirTicketing) return newAirTicketing;


    debugger
    // Map main properties
    newAirTicketing.id = incomingAirTicketing.id || null;
    newAirTicketing.airTicketType = incomingAirTicketing.airTicketType?.trim() || '';
    newAirTicketing.travelDate = incomingAirTicketing.travelDate || null;
    newAirTicketing.Sector = incomingAirTicketing.Sector?.trim() || '';
    newAirTicketing.noOfTravelers = incomingAirTicketing.noOfTravelers || null;
    newAirTicketing.travelClass = incomingAirTicketing?.travelClass || '';
    newAirTicketing.ticketType = incomingAirTicketing?.ticketType || '';
    newAirTicketing.airTicketStatus = incomingAirTicketing?.airTicketStatus || '';
    newAirTicketing.visaStatus = incomingAirTicketing?.visaStatus || '';
    newAirTicketing.passportValidity = incomingAirTicketing.passportValidity || null;
    newAirTicketing.quoteGiven = incomingAirTicketing.quoteGiven?.trim() || '';
    newAirTicketing.notes = incomingAirTicketing.notes || '';
    newAirTicketing.airTicketCode = incomingAirTicketing.airTicketCode || null;
    debugger;
    newAirTicketing.assigneeTo_UserID = incomingAirTicketing.assigneeTo_UserID || currentUser?.user?.userId;
    newAirTicketing.createdBy_UserID = incomingAirTicketing.createdBy_UserID || currentUser?.user?.userId;
    newAirTicketing.createdAt = incomingAirTicketing.createdAt || new Date().toISOString();
    newAirTicketing.updatedAt = incomingAirTicketing.updatedAt || new Date().toISOString();
    newAirTicketing.status = incomingAirTicketing.status || Constants.LeadStatusOptions.OPEN;


    debugger;
    console.log("Mapped Air Ticketing Obj....:", newAirTicketing);
    return newAirTicketing;
  };

  const mapIncomingLeadToModel = (incomingLead) => {

    debugger;
    const newLead = mapObject(lead, getEmptyLeadObj())
    console.log("1. API lead:", incomingLead?.mobileCountryCode);
    console.log("2. Mapped lead:", newLead?.mobileCountryCode);
    console.log("Mapped Lead Data : ", newLead);
    newLead.mobileCountryCode = incomingLead.mobileCountryCode || '+91';
    console.log("IN mppping the incoming lead.:", incomingLead.category?.$type?.toLowerCase()); // no category: opened from a birthday reminder
    if (incomingLead.category) {
      switch (incomingLead.category.$type?.toLowerCase()) {
        case "visa": {
          const mappedVisa = mapObject(incomingLead.category, getEmptyVisaObj());
          newLead.category = mappedVisa;
          setVisaObj(mappedVisa);
          setSelectedLeadName(incomingLead.category.categoryName || "Visa");
          break;
        }

        case "air ticketing": {
          const mappedAirTicketing = mapObject(incomingLead.category, getEmptyAirTicketObj());
          newLead.category = mappedAirTicketing;
          setAirTicketingLeadObj(mappedAirTicketing);
          setSelectedLeadName(incomingLead.category.categoryName || "Air Ticketing");
          break;
        }

        case "car rentals": {
          const mappedCarRentals = mapObject(incomingLead.category, getEmptyCarLeadObj());
          newLead.category = mappedCarRentals;
          setCarLeadObj(mappedCarRentals);
          setSelectedLeadName(incomingLead.category.categoryName || "Car Rentals");
          break;
        }

        case "holiday": {
          debugger;
          const mappedHolidayLead = mapObject(incomingLead.category, getEmptyHolidayLeadObj());
          newLead.category = mappedHolidayLead;
          mappedHolidayLead.preferredTravelDate = formatHolidayDateForDisplay(mappedHolidayLead.preferredTravelDate);
          setHolidayLeadObj(mappedHolidayLead);
          setSelectedLeadName(incomingLead.category.categoryName || "Holiday");
          break;
        }
      }

    } else {
      // No category → decide default (Visa example here)
      // const visadObj = getEmptyVisaObj();
      // visadObj.createdBy_UserID = currentUser?.user?.userId;
      // visadObj.assigneeTo_UserID = currentUser?.user?.userId;
      // newLead.category = visadObj;
      // setVisaObj(visadObj);
      newLead.category = null;
      setVisaObj(getEmptyVisaObj());
      visadObj.createdBy_UserID = currentUser?.user?.userId;
      visadObj.assigneeTo_UserID = currentUser?.user?.userId;
      newLead.category = visadObj;
    }

    return newLead;







  };

  // Release V8 · Duplicate lead check: `phone` lets a caller check a number/code that is not in
  // leadObj yet (country code just picked). Returns "duplicate", "clear", "error" or "skipped".
  // Release V8: the code + number of the last finished check, so leaving the mobile box again
  // (e.g. to open the country-code list after "Use a different mobile number") does not re-check
  // the same number with the old code and bring the dialog back.
  const lastMobileCheckRef = useRef({ key: "", result: "" });
  // Release V8: set when the user leaves the number for the country-code box (check waits for the code)
  const deferredMobileCheckRef = useRef(false);

  const onMobileChangeFocus = async (value, phone = null, { skipIfUnchanged = false } = {}) => {
    if (isUpdateMode && value != null)
      return "skipped"; // if in update mode then return

    const mobileToCheck = (phone?.mobileNo ?? leadObj.mobileNo ?? "").trim();
    const codeToCheck = (phone?.mobileCountryCode ?? leadObj.mobileCountryCode ?? '').trim() || '+91';
    const checkKey = `${codeToCheck}|${mobileToCheck}`;
    // Skip only a number already found free. A number found to exist is checked (and the dialog shown)
    // again every time, e.g. after "Use a different mobile number" when the number was not changed.
    if (skipIfUnchanged && lastMobileCheckRef.current.key === checkKey && lastMobileCheckRef.current.result === "clear") {
      return "clear";
    }

    setISLeadsForPhoneVisible(false);

    const str = validMobileNoLive(mobileToCheck, "Mobile No");
    if (str) return "skipped"; // if invalid mobile no then return
    else if (!sessionUser?.token) return "skipped"; // if no token then return
    else if (!sessionUser?.user?.userId) return "skipped"; // if no user id then return
    else if (!mobileToCheck) return "skipped"; // if no mobile no then return
    else {
      setIsScreenLocked(true);

      try {
        const res = await axios.get(checkDuplicateMobileAPI, {
          headers: {
            Authorization: `Bearer ${sessionUser.token}`, // ✅ JWT token
            "Content-Type": "application/json"
          },
          params: {
            assigneeUserID: sessionUser.user.userId,
            mobile: mobileToCheck,
            mobileCountryCode: codeToCheck
          }
        });

        console.log("Duplicate mobile check response:", res.data);

        if (res.data && res.data.length > 0) {
          if (value != null) {
            showMessage(
              "Duplicate mobile number found. Please check the existing leads.",
              MESSAGE_TYPES.WARNING
            );
          }
          console.log("Duplicate mobile number found. Leads:", res.data);
          setISLeadsForPhoneVisible(true);
          setLeadsForPhoneNumber(res.data);
          lastMobileCheckRef.current = { key: checkKey, result: "duplicate" };
          return "duplicate";
        } else {
          setISLeadsForPhoneVisible(false);
          lastMobileCheckRef.current = { key: checkKey, result: "clear" };
          return "clear";
        }
      } catch (error) {
        console.error("Error checking duplicate mobile number:", error);
        showMessage(
          "Something went wrong while checking the mobile number. Please try again.",
          MESSAGE_TYPES.ERROR
        );
        return "error";
      } finally {
        setIsScreenLocked(false);
      }
    }
  };

  const handleMobileBlur = async (e) => {
    const mobileNo = e.target.value;

    // Release V8: going from the number to the country-code box means the code is about to change:
    // do not check with the old code now. Picking a code checks the number with it; closing the
    // list without picking checks it with the current code (see the isCodeOpen effect).
    if (!isUpdateMode && codeDropdownRef.current && e.relatedTarget && codeDropdownRef.current.contains(e.relatedTarget)) {
      deferredMobileCheckRef.current = true;
      return;
    }

    // keep whatever validation you already had before the API call
    if (!mobileNo || mobileNo.length !== 10) {
      return;
    }

    setIsCheckingMobile(true);
    document.body.style.cursor = 'wait';

    try {
      // Release V8: skip when this code + number was already checked (only a change re-checks here)
      await onMobileChangeFocus(e, null, { skipIfUnchanged: true });
    } catch (error) {
      console.error('Failed to check existing customer:', error);
      // surface this to the user however you already do errors —
      // e.g. setErrors(prev => ({ ...prev, mobileNo: 'Could not verify this number' }))
    } finally {
      document.body.style.cursor = 'default';
      setIsCheckingMobile(false);
    }
  };

  const handleContinueWithNewLead = () => {
    debugger;
    const mainLead = leadsForPhoneNumber[0]?.mainLead; // DashboardRowDto

    // Release V8 · Duplicate lead check: if the user already chose a category and filled the form
    // (the number was found again at save time), keep everything filled and only switch the customer
    if (mainLead && selectedLeadName) {
      setLeadObj(prev => ({
        ...prev,
        leadID: mainLead.leadID || 0,
        title: mainLead.title || prev.title || '',
        fName: mainLead.fName || '',
        mName: mainLead.mName || '',
        lName: mainLead.lName || '',
        gender: mainLead.gender || prev.gender || '',
        birthDate: mainLead.birthDate || prev.birthDate || null,
        mobileNo: mainLead.mobileNo || prev.mobileNo || '',
        mobileCountryCode: (mainLead.mobileCountryCode || '').trim() || '+91',
        emailId: mainLead.emailId || prev.emailId || '',
        city: mainLead.city || prev.city || '',
        area: mainLead.area || prev.area || '',
        customerType: prev.customerType || mainLead.customerType || null,
        enquiryMode: prev.enquiryMode || mainLead.enquiryMode || null,
        enquirySource: prev.enquirySource || mainLead.enquirySource || null,
      }));
      setIsUpdateMode(false);
      setISLeadsForPhoneVisible(false);
      showMessage(
        `Customer switched to ${[mainLead.fName, mainLead.lName].filter(Boolean).join(' ') || 'the existing customer'}. Your ${selectedLeadName} details are kept.`,
        MESSAGE_TYPES.INFO
      );
      return;
    }

    const freshLead = getEmptyLeadObj(); // brand-new lead, no leadID carried over
    debugger;
    if (mainLead) {
      // Only customer-identity fields — adjust names to match your DashboardRowDto exactly
      freshLead.leadID = mainLead.leadID || 0;
      freshLead.title = mainLead.title || '';
      freshLead.fName = mainLead.fName || '';
      freshLead.mName = mainLead.mName || '';
      freshLead.lName = mainLead.lName || '';
      freshLead.gender = mainLead.gender || '';
      freshLead.birthDate = mainLead.birthDate || null;
      freshLead.mobileNo = mainLead.mobileNo || leadObj.mobileNo || '';
      freshLead.mobileCountryCode = (mainLead.mobileCountryCode || '').trim() || '+91'; // Release V8: legacy blank = India
      freshLead.emailId = mainLead.emailId || '';
      freshLead.city = mainLead.city || '';
      freshLead.area = mainLead.area || '';
      freshLead.customerType = mainLead.customerType || null;
      freshLead.enquiryMode = mainLead.enquiryMode || null;
      freshLead.enquirySource = mainLead.enquirySource || null;
    }

    setLeadObj(freshLead);
    setIsUpdateMode(false);      // stays a create, not an update
    setSelectedLeadName("");     // force the user to pick a category for this new lead

    // reset all category objects so nothing bleeds over from the matched lead
    setVisaObj(getEmptyVisaObj());
    setAirTicketingLeadObj({ ...getEmptyAirTicketObj(), airTicketType: "Domestic" });
    setCarLeadObj(getEmptyCarLeadObj());
    setHolidayLeadObj(getEmptyHolidayLeadObj());

    setISLeadsForPhoneVisible(false);
  };

  // Release V8: undo "Add new lead for …": clear the customer's own details and number so another
  // person is never saved under that customer's name; the enquiry already typed (category, travel
  // details, follow-up, enquiry mode / source) stays.
  const handleNotThisCustomer = () => {
    const empty = getEmptyLeadObj();
    setLeadObj(prev => ({
      ...prev,
      leadID: 0,
      title: empty.title,
      fName: empty.fName,
      mName: empty.mName,
      lName: empty.lName,
      gender: empty.gender,
      birthDate: empty.birthDate,
      mobileNo: '',
      emailId: empty.emailId,
      city: empty.city,
      area: empty.area,
      customerType: empty.customerType,
    }));
    lastMobileCheckRef.current = { key: "", result: "" };
    setISLeadsForPhoneVisible(false);
    setTimeout(() => {
      const mobileInput = document.querySelector('input[name="mobileNo"]');
      if (mobileInput) mobileInput.focus();
    }, 0);
  };

  // Release V8 · Duplicate lead check: close the panel and let the user type another number;
  // everything already filled stays, and the number is checked again when they leave the box / save
  const handleChangeMobileNumber = () => {
    lastMobileCheckRef.current = { key: "", result: "" }; // leaving the box checks the number again
    setISLeadsForPhoneVisible(false);
    // Release V8: clear the number, so the user has to type the other number (and it is checked)
    setLeadObj(prev => ({ ...prev, leadID: 0, mobileNo: '' }));
    setTimeout(() => {
      const mobileInput = document.querySelector('input[name="mobileNo"]');
      if (mobileInput) mobileInput.focus();
    }, 0);
  };

  // const fetchEnquiryDetails = async () => {
  //   debugger;
  //   const enqmodes = await axios.get(getEnquiryModesListEndPoint, {
  //     headers: {
  //       Authorization: `Bearer ${sessionUser.token}`,
  //     },
  //   })
  //     .then((res) => {
  //       console.log('Fetching Enquiry Modes in Lead Generate Page ...', res.data);
  //       setEnquiryMode(res.data || []);
  //     }
  //     ).catch((err) => {
  //       debugger;
  //       console.error("Failed to fetch Enquiry Modes :", err);
  //       console.error("Failed ......... :", err.response.data);

  //     })
  //     .finally(() => {
  //       // Always executed, regardless of success or error
  //       console.log('Enquiry Modes Fetch function finished.')
  //       // alert("Enquiry Modes Fetch function finished.");
  //     })

  //   // for Enquiry Source API
  //   try {
  //     const enqSource = await axios.get(getEnquirySourceListEndPoint, {

  //       headers: {
  //         Authorization: `Bearer ${sessionUser.token}`,
  //       }
  //     });
  //     setEnquirySource(enqSource.data || []);
  //     console.log("Enquiry Source fetch Successfully", enqSource.data);
  //   } catch (err) {
  //     console.log("Failed to fetch Enquiry Source: ", err);
  //   }

  //   // for CustomerType API
  //   try {
  //     const custType = await axios.get(getCustomerTypeListEndPoint, {
  //       headers: {
  //         Authorization: `Bearer ${sessionUser.token}`
  //       }
  //     });
  //     setCustomerType(custType.data || []);
  //     console.log("customer Type fetch Successfully", custType.data);
  //   } catch (err) {
  //     console.log("Failed to fetch Customer Type: ", err);
  //   }
  // }


  

  //  for Lead Status API
  
  
const fetchEnquiryDetails = async (headers) => {
  const results = await Promise.allSettled([
    axios.get(getEnquiryModesListEndPoint, { headers }),
    axios.get(getEnquirySourceListEndPoint, { headers }),
    axios.get(getCustomerTypeListEndPoint, { headers }),
  ]);

  const [modes, sources, customerTypes] = results;

  if (modes.status === "fulfilled") {
    setEnquiryMode(modes.value.data || []);
  } else {
    console.error("Failed to fetch enquiry modes:", modes.reason);
  }

  if (sources.status === "fulfilled") {
    setEnquirySource(sources.value.data || []);
  } else {
    console.error("Failed to fetch enquiry sources:", sources.reason);
  }

  if (customerTypes.status === "fulfilled") {
    setCustomerType(customerTypes.value.data || []);
  } else {
    console.error("Failed to fetch customer types:", customerTypes.reason);
  }
};

const fetchLeadStatus = async (headers) => {
  try {
    const response = await axios.get(
      getLeadStatusListMasterEndPoint,
      { headers }
    );

    setleadStatusMasterList(response.data || []);
  } catch (error) {
    console.error("Failed to fetch lead status:", error);
  }
};

const fetchLeadCategoriesByUserId = async (headers) => {
  try {
    const response = await axios.get(
      getLeadCategoriesByUserId,
      {
        params: {
          userId: sessionUser.user.userId,
        },
        headers,
      }
    );

    setLeadCategoriesByUserIdList(response.data || {});
  } catch (error) {
    console.error("Failed to fetch lead categories:", error);
  }
};

  
  // const fetchLeadStatus = async () => {
  //   try {
  //     const leadStatus = await axios.get(getLeadStatusListMasterEndPoint, {
  //       headers: {
  //         Authorization: `Bearer ${sessionUser.token}`,
  //       },
  //     });
  //     setleadStatusMasterList(leadStatus.data || []);
  //     console.log("Lead Status fetch Successfully", leadStatus.data);
  //   } catch (err) {
  //     console.error("Error fetching Lead Status:", err);
  //     throw err;
  //   }
  //   finally {

  //   }
  // };

  // const fetchLeadCategoriesByUserId = async () => {
  //   try {
  //     const leadCategoriesByUserId = await axios.get(getLeadCategoriesByUserId, {
  //       params: {
  //         userId: sessionUser.user.userId,
  //       },
  //       headers: {
  //         Authorization: `Bearer ${sessionUser.token}`,
  //       },
  //     });
  //     setLeadCategoriesByUserIdList(leadCategoriesByUserId.data || []);
  //     console.log("Lead Categories fetch Successfully", leadCategoriesByUserId.data);
  //   } catch (err) {
  //     console.error("Error fetching Lead Categories:", err);
  //     throw err;
  //   }
  // };
  console.log("sessionUser object:", sessionUser);
  console.log("useId : ", sessionUser.user.userId);

  // Initialize leadObj on prop change
  useEffect(() => {

    // Api data return first here 
    debugger;

    if (lead && Object.keys(lead).length > 0) {

      debugger;

      const mappedLead = mapIncomingLeadToModel(lead);

      setLeadObj(mappedLead);
      setIsUpdateMode(true);

      //checkDuplicateFromReminder();  // to check duplicate from reminder if coming from reminder panel
      // setSubmitBtnTxt("Update Lead");
      // setFormHeader("Update Lead Form");
    } else {
      //***************************************    New Lead Generation    **********************************************///
      // Release V8 · Duplicate lead check: start with +91 (or the code already picked), never blank;
      // the country list can arrive after the user has typed the number and left the box
      setLeadObj(prev => ({
        ...getEmptyLeadObj(),
        mobileCountryCode: prev?.mobileCountryCode || '+91',
        mobileCountryId: prev?.mobileCountryId,
      }));
      setLeadObj(prev => ({ ...prev, category: null })); // reset category data
      setIsUpdateMode(false);
      // setSubmitBtnTxt("Generate Lead");
      setFormHeader("Lead Generation Form");

      /****************************************************************************************************************** */
    }
  }, [lead]);

  // Release V8 · Call Outreach: pre-fill the lead object with the contact's number and the source
  useEffect(() => {
    if (!callOutreachPrefill?.mobileNo) return;
    setLeadObj(prev => ({
      ...prev,
      mobileNo: callOutreachPrefill.mobileNo,
      mobileCountryCode: callOutreachPrefill.mobileCountryCode || prev.mobileCountryCode,
      enquirySource: callOutreachPrefill.enquirySourceId ?? prev.enquirySource,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ...then, once, show the leads that already exist for that number (same check as leaving the mobile box)
  useEffect(() => {
    if (!callOutreachPrefill || callOutreachCheckDone.current) return;
    if (leadObj?.mobileNo !== callOutreachPrefill.mobileNo || !sessionUser?.token) return;
    callOutreachCheckDone.current = true;
    onMobileChangeFocus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadObj?.mobileNo, sessionUser?.token]);

  useEffect(() => {
    debugger;

    if (!leadObj?.mobileNo) return;
    if (!viewAllLeads) return;

    checkDuplicateFromReminder();

  }, [leadObj, viewAllLeads, isUpdateMode]); // Run when leadObj or viewAllLeads changes

  // Fetch Lead Categories
  // useEffect(() => {
  //   // const fetchLeadCategories = async () => {
  //   //   try {
  //   //     const res = await axios.get(LeadCategoryAPI);
  //   //     if (res.data) setLeadCategoryList(res.data);
  //   //   } catch (err) {
  //   //     console.error("Error fetching Lead Categories:", err);
  //   //   }
  //   // };
  //   // fetchLeadCategories();
  //   fetchLeadCategoriesByUserId();
  //   fetchEnquiryDetails();
  //   fetchLeadStatus();
  // }, []);

  // for mobile country code
  useEffect(() => {
    // Fetch country codes
    const fetchMobileCountryCodeList = async () => {
      try {
        debugger;
        //commented on 07.12.2026
        // const res = await axios.get(getMobileCountryCodeListMasterEndPoint);
        // setMobileCountryCode(Array.isArray(res.data) ? res.data : res.data?.data || []);
        const res = await axios.get(getMobileCountryCodeListMasterEndPoint);
        debugger;
        const list = Array.isArray(res.data) ? res.data : res.data?.data || [];

        // +91 (India) sabse upar, baaki country name se A-Z
        const sorted = [...list].sort((a, b) => {
          if (a.mobileCode?.trim() === '+91') return -1;
          if (b.mobileCode?.trim() === '+91') return 1;
          return (a.countryName || '').localeCompare(b.countryName || '');
        });
        setMobileCountryCode(sorted);


        // Sirf create mode mein: list ka pehla item (India) default set karo
        const isEdit = lead && Object.keys(lead).length > 0;
        // Call Outreach: the contact's own country code; otherwise India
        const outreachCountry = callOutreachPrefill
          ? sorted.find(c => c.mobileCode?.trim() === callOutreachPrefill.mobileCountryCode)
          : null;
        const defaultCountry = outreachCountry || sorted[0];
        if (!isEdit && defaultCountry) {
          setLeadObj(prev => ({
            ...prev,
            mobileCountryId: defaultCountry.id,
            mobileCountryCode: defaultCountry.mobileCode.trim(),
          }));
        }

      } catch (error) {
        console.error("Error while fetching country code list.", error);
      }
    };
    fetchMobileCountryCodeList();
  }, []);

  // Default +91
  // useEffect(() => {
  //   debugger;
  //   if (!leadObj.mobileCountryCode) {
  //     setLeadObj(prev => ({ ...prev, mobileCountryCode: '+91' }));
  //   }
  // }, [leadObj.mobileCountryCode]);

  // Release V8: the code list closed without a new code being picked after the user left the
  // number for it: check the number now with the current code (skipped if already checked).
  useEffect(() => {
    if (isCodeOpen || !deferredMobileCheckRef.current) return;
    deferredMobileCheckRef.current = false;
    if (leadObj.mobileNo && !validMobileNoLive(leadObj.mobileNo, "Mobile No")) {
      onMobileChangeFocus(true, null, { skipIfUnchanged: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCodeOpen]);

  // dropdown will close after clicking to outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (codeDropdownRef.current && !codeDropdownRef.current.contains(e.target)) {
        setIsCodeOpen(false);
        setCodeSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  debugger;
  // Selected country (to see name)
  // const selectedCountryCode = leadObj.mobileCountryCode || '+91';
  // const selectedMobileCountry = useMemo(
  //   () =>
  //     mobileCountryCode.find(c => c.id === leadObj.mobileCountryId) ||
  //     (selectedCountryCode === '+91'
  //       ? mobileCountryCode.find(c => c.countryName?.trim().toLowerCase() === 'india')
  //       : mobileCountryCode.find(c => c.mobileCode?.trim() === selectedCountryCode)),
  //   [mobileCountryCode, leadObj.mobileCountryId, selectedCountryCode]
  // );
  const selectedCountryCode = leadObj.mobileCountryCode || '';

  // Release V8 (2026-12-23): "Lead created by" and "Current owner" at the top of the form.
  // 2026-12-24: a saved lead always shows what the server sent for that enquiry (CreatedBy_UserID and
  // Assignee_UserID of its own table), never the logged-in user; only a new lead shows the logged-in user.
  const myUserId = sessionUser?.user?.userId || '';
  const openedEnquiry = lead?.category;
  const enquiryCreatorId = (isUpdateMode ? (openedEnquiry?.createdBy_UserID || lead?.leadCreatedBy) : myUserId) || '';
  const enquiryOwnerId = (isUpdateMode ? (openedEnquiry?.assignee_UserID || lead?.leadAssignedTo) : myUserId) || '';
  const [userNames, setUserNames] = useState({}); // login ID -> "First Last"
  const requestedNamesRef = useRef(new Set()); // IDs already asked for (not cancelled when the form reloads)
  useEffect(() => {
    const missing = [...new Set([enquiryCreatorId, enquiryOwnerId])]
      .filter(id => id && !userNames[id] && !requestedNamesRef.current.has(id));
    if (!missing.length || !sessionUser?.token) return;
    missing.forEach(id => requestedNamesRef.current.add(id));
    axios.get(`${config.apiUrl}/Users/GetUserDisplayNames`, {
      headers: { Authorization: `Bearer ${sessionUser.token}` },
      params: { userIds: missing.join(','), t: Date.now() }, // never a cached copy (an old one held a web page)
    })
      .then(res => {
        const found = {};
        (Array.isArray(res.data) ? res.data : []).forEach(u => { if (u?.userId) found[u.userId] = u.name || u.userId; });
        setUserNames(prev => ({ ...prev, ...found }));
      })
      .catch(() => missing.forEach(id => requestedNamesRef.current.delete(id))); // try again next time; the ID is shown meanwhile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enquiryCreatorId, enquiryOwnerId, sessionUser?.token]);
  const nameOfUser = (id) => (id ? userNames[id] || id : 'Not recorded');
  // Release V8: an existing customer is on the form ("Add new lead for …"): their number is locked;
  // it changes only in Phone Book, or "Not this customer" clears the customer and frees the number.
  const isExistingCustomerPicked = !isUpdateMode && Number(leadObj.leadID) > 0;
  const isNumberLocked = isUpdateMode || isExistingCustomerPicked;
  // Release V8 · WhatsApp: the name shown in the WhatsApp window
  const leadDisplayName = [leadObj.title, leadObj.fName, leadObj.mName, leadObj.lName].map((part) => String(part ?? '').trim()).filter(Boolean).join(' ');
  // responsible  to display contry name from country code 
  const selectedMobileCountry = useMemo(
    () =>
      mobileCountryCode.find(c => c.id === leadObj.mobileCountryId) ||
      mobileCountryCode.find(c => c.mobileCode?.trim() === selectedCountryCode),
    [mobileCountryCode, leadObj.mobileCountryId, selectedCountryCode]
  );

  // Search filter for country (API order same)
  const filteredCountryCodes = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    if (!q) return mobileCountryCode;
    return mobileCountryCode.filter(c =>
      c.countryName?.toLowerCase().includes(q) ||
      c.mobileCode?.replace('+', '').includes(q.replace('+', ''))
    );
  }, [mobileCountryCode, codeSearch]);

  // Country select
  const handleCountryCodeSelect = (country) => {
    debugger;
    deferredMobileCheckRef.current = false; // the check below uses the picked code
    const newCode = country.mobileCode.trim();
    const codeChanged = newCode !== (leadObj.mobileCountryCode || '');
    setLeadObj(prev => ({
      ...prev,
      mobileCountryId: country.id,
      mobileCountryCode: newCode,
      // Release V8 · Duplicate lead check: a different number is a different customer
      leadID: codeChanged && !isUpdateMode ? 0 : prev.leadID,
    }));
    setIsCodeOpen(false);
    setCodeSearch('');
    setErrors(prev => ({ ...prev, mobileCountryCode: '' })); // Release V8: a code was picked

    // Release V8 · Duplicate lead check: the number was checked with the old code, so check it again
    if (codeChanged && !isUpdateMode && leadObj.mobileNo) {
      onMobileChangeFocus(true, { mobileNo: leadObj.mobileNo, mobileCountryCode: newCode });
    }
  };

  useEffect(() => {
    if (!sessionUser?.token || !sessionUser?.user?.userId) {
      return;
    }

    const headers = {
      Authorization: `Bearer ${sessionUser.token}`,
    };

    let isMounted = true;

    const initializeLookups = async () => {
      const results = await Promise.allSettled([
        fetchLeadCategoriesByUserId(headers),
        fetchEnquiryDetails(headers),
        fetchLeadStatus(headers),
      ]);

      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.error(
            `Lookup initialization failed at index ${index}:`,
            result.reason
          );
        }
      });
    };

  initializeLookups();

  return () => {
    isMounted = false;
  };
}, [sessionUser?.token, sessionUser?.user?.userId]);


  //To check which mobilecountrycode selected for leadobj 
  useEffect(() => {
    debugger;
    console.log("3. Final leadObj:", leadObj?.mobileCountryCode);
  }, [leadObj?.mobileCountryCode]);


  // Set selected lead name whenever leadObj.fK_LeadCategoryID or categories update
  useEffect(() => {
    //   // Comment its old code for category list which fetch all categories 
    // //   if (leadObj.fK_LeadCategoryID && leadCategoryList) {
    // //     const name = leadCategoryList[leadObj.fK_LeadCategoryID];
    // //     setSelectedLeadName(name || "");
    // //   }
    // // }, [leadObj.fK_LeadCategoryID, leadCategoryList]);  
    if (leadObj.fK_LeadCategoryID && leadCategoriesByUserIdList) {
      const name = leadCategoriesByUserIdList[leadObj.fK_LeadCategoryID];
      setSelectedLeadName(name || "");
    }
  }, [leadObj.fK_LeadCategoryID, leadCategoriesByUserIdList]);
  //********************Above code commented by pri on 29.12.2025***************//
  console.log("status:", leadObj.statusDescription);
  console.log("Selected Status", selectedStatusId);
  console.log("Lost:", Constants.LeadStatus.Lost);
  console.log("Postponed:", Constants.LeadStatus.Postponed);




  // Fetch countries and country codes This is original commented on 25.11.2025 use effect 
  useEffect(() => {
    // fetch("https://restcountries.com/v3.1/all")
    //   .then(res => res.json())
    //   .then(data => setCountryCode(data || []))
    //   .catch(err => console.error(err));

    // fetch("https://countriesnow.space/api/v0.1/countries/positions")
    //   .then(res => res.json())
    //   .then(data => setCountries(data.data || []))
    //   .catch(err => console.error(err));
  }, []);



  const handleChangeForCategory = (e) => {
    debugger;
    console.log("In handle change for category changed...", e.target.value);
    const val = Number(e.target.value);
    setLeadObj(prev => ({ ...prev, fK_LeadCategoryID: val }));

    //setSelectedLeadName(leadCategoryList[val] || "");
    setSelectedLeadName(leadCategoriesByUserIdList[val] || "");
    debugger;

    switch (leadCategoriesByUserIdList[val]) {
      case 'Visa':
        debugger;
        setLeadObj(prev => ({ ...prev, category: getEmptyVisaObj() }));
        break;
      case 'Air Ticketing':
        setLeadObj(prev => ({ ...prev, category: getEmptyAirTicketObj() }));
        break;

      case 'Car Rentals':
        setLeadObj(prev => ({ ...prev, category: getEmptyCarLeadObj() }));
        break;

      case 'Holiday':
        setLeadObj(prev => ({ ...prev, category: getEmptyHolidayLeadObj() }));
        break;

      default:
        return null;
    }
  };
  // const handleChangeStatusReason = (e) => {
  //   const value = e.target.value;
  //   //  const value = Number(e.target.value);  // I am not used it but saved for future prospective  

  //   debugger;
  //   handleChange(e);   // updates LeadObj
  //   setSelectedStatusId(value); // store immediately  added newly on 06.01.2026 store status value 
  //   debugger;
  //   console.log(" status value :", value)
  //   let tempStatus = leadStatusMasterList.find(s => s.id == value)?.statusName || 'Unknown';
  //   setStatusText(tempStatus);
  //   console.log("lead status master list:", leadStatusMasterList);
  //   console.log("status text : ", tempStatus);
  //   if (tempStatus === "Lost" || tempStatus === "Postponed") {

  //     setStatusReason(true);
  //   }
  // };                // Commited on 18.03.2026
  const handleChangeStatusReason = (e) => {
    const value = e.target.value;

    let tempStatus =
      leadStatusMasterList.find((s) => s.id == value)?.statusName || "Unknown";

    setStatusText(tempStatus);
    setSelectedStatusId(value);

    if (tempStatus === "Lost" || tempStatus === "Postponed") {
      setPendingStatus(value);     // store only
      setStatusReason(true);       // open modal
    } else {
      handleChange(e);             // normal case
    }
  };


  // const handleSaveReason = (reason) => {
  //   handleChange({ target: { name: "leadReason", value: reason } });
  //   setStatusReason(false);

  // };    // Commited on 18.03.2026
  const handleSaveReason = ({ reason, remark, followUpDate, competitorId = null, otherCompetitor = null }) => {
    // Release V8 · Competitor losses: which company, for the reason "Competitor" (the API checks it again)
    setLeadObj(prev => ({ ...prev, competitorId, otherCompetitor }));

    // ✅ status update
    handleChange({
      target: { name: "leadStatus", value: pendingStatus },
    });

    // ✅ reason update
    handleChange({
      target: { name: "leadStatusReason", value: reason },
    });

    // ✅ remark update
    handleLostPosteponedRemarkChange({
      target: { name: "notes", value: remark },
    });
    // ONLY update follow-up for Postponed
    if (pendingStatus == 3 && followUpDate) {
      setLeadObj(prev => ({
        ...prev,
        followUpDate: followUpDate,
      }));
    }

    setStatusReason(false);
    setPendingStatus(null);
  };
  const handleCancelReason = () => {
    setStatusReason(false);
    setPendingStatus(null);
  };

  console.log("leadStatusReason:  ", leadObj.leadStatusReason);
  React.useEffect(() => {

    debugger;


  }, [selectedLeadName, visadObj]);


  const validate = () => {

    let errs = {};

    return errs;
  }

  const handleChangeforDropdown = (e) => {
    const { name, value } = e.target;
    setLeadObj((prev) => ({
      ...prev,
      [name]: value === "" ? null : value, // convert empty string to null
    }));
  };

  const handleChange = (e) => {

    debugger;

    const { name, value } = e.target;
    // Release V8 · Duplicate lead check: if the number changes after "Continue with New Lead",
    // the matched customer's leadID must not stay on the form (it would overwrite that customer)
    if (name === "mobileNo" && !isUpdateMode) {
      setLeadObj(prev => ({ ...prev, mobileNo: value, leadID: value === prev.mobileNo ? prev.leadID : 0 }));
    } else {
      setLeadObj(prev => ({ ...prev, [name]: value }));
    }
    // setLeadObj((prev) => ({
    //   ...prev,
    //   [name]:
    //     value === "" // if empty string
    //       ? null      // convert to null
    //       : isNaN(value) // check if it's a number (like IDs in dropdown)
    //       ? value     // keep as string (e.g., text, email)
    //       : Number(value), // convert to number if numeric
    // }));
    setFormData(prev => ({ ...prev, [name]: value }));
    console.log("Category Changed...", formData);

    // Live validation only first,middle,last name , mobileno andd email 
    let errMsg = "";   //common for all 
    if (name === "fName") errMsg = validNameLive(value, "First Name");
    if (name === "mName") errMsg = validNameLive(value, "Middle Name");
    if (name === "lName") errMsg = validNameLive(value, "Last Name");
    if (name === "mobileNo") errMsg = validMobileNoLive(value, "Mobile No");
    if (name === "emailId") errMsg = validEmailLive(value, "Email No");



    setErrors((prev) => ({ ...prev, [name]: errMsg })); // common for all 



  };

  const handleLostPosteponedRemarkChange = (e) => {
    const { value } = e.target;
    debugger;
    setLeadObj(prev => ({ ...prev, remark: value }));

    switch (selectedLeadName.toLowerCase()) {
      case 'air ticketing':
        debugger;
        setAirTicketingLeadObj(prev => ({ ...prev, notes: value }));
        break;

      case 'visa':
        debugger;
        setVisaObj(prev => ({ ...prev, notes: value }));
        break;

      case 'car rentals':
        debugger;
        setCarLeadObj(prev => ({ ...prev, notes: value }));
        break;

      default:
        return null
    }

  };

  useEffect(() => {
    if (isViewMode || isEditMode) return;

    const entries = Object.entries(leadCategoriesByUserIdList);

    if (entries.length === 1 && !leadObj.fK_LeadCategoryID) {
      const [key] = entries[0];

      handleChangeForCategory({
        target: {
          value: key,
        },
      });
    }
  }, [
    leadCategoriesByUserIdList,
    leadObj.fK_LeadCategoryID,
    isViewMode,
    isEditMode,
  ]);

  const handleSpecialRequirementsChange = (e) => {
    const { value, checked } = e.target;
    setLeadObj(prev => {
      const currentReqs = prev.specialRequirements || [];
      if (checked) {
        // Add requirement if it's not already there
        return { ...prev, specialRequirements: [...new Set([...currentReqs, value])] };
      } else {
        // Remove requirement
        return { ...prev, specialRequirements: currentReqs.filter(req => req !== value) };
      }
    });
  };



  const renderCategoryFields = () => {
    console.log("In renderCategoryFields Lead Object....:", leadObj);
    console.log("In renderCategoryFields CarRentalsObj....:", carLeaddObj);
    console.log("In renderCategoryFields VisaObj....:", visadObj);
    console.log("In renderCategoryFields AirTicketingObj....:", airTicketingdObj);
    console.log("In renderCategoryFields HolidayLeadObj....:", holidayLeadObj);

    switch (selectedLeadName.toLowerCase()) {

      case 'visa':
        // return <LeadVisa visadObj={visadObj} countries={countries} setVisaLeadObj={setVisaObj}  histories={leadObj.histories} />;
        return (
          <>
            {(

              console.log("Histories to pass to HistoryHover:", leadObj.histories),
              <LeadVisa
                visadObj={visadObj}
                // countries={countries}
                setVisaLeadObj={setVisaObj}
                histories={leadObj.histories || []}
                isUpdate={isUpdateMode} // fallback to empty array
                mode={mode}  // PASS MODE
              />

            )}
          </>
        );
      case 'air ticketing':
        // return<LeadAirTicketing airTicketingdObj={airTicketingdObj} setAirTicketingLeadObj={setAirTicketingLeadObj} histories={leadObj.histories}>
        // return <LeadAirTicketing formData={formData} handleChange={handleChange} />;
        return (
          <>
            {(
              console.log("History to pass to HistoryHover:", LeadObj.histories),

              <LeadAirTicketing
                airTicketingdObj={airTicketingdObj}
                setAirTicketingLeadObj={setAirTicketingLeadObj}
                histories={leadObj.histories || []}
                isUpdate={isUpdateMode} // fallback to empty array
                mode={mode}
              />
            )}
          </>

        );

      case 'car rentals':
        //return <LeadCarRental cities={cities} loading={loading} handleChange={handleChange}  />
        return (
          <>
            {(
              console.log("History to pass to HistoryHover:", LeadObj.histories),

              <LeadCarRental

                carLeaddObj={carLeaddObj}
                setCarLeadObj={setCarLeadObj}
                // cities={cities}
                handleChange={handleChange}
                histories={leadObj.histories || []}
                mode={mode}   // PASS MODE

                isUpdate={isUpdateMode} // fallback to empty array
              // readOnly={readOnly}

              />


            )}
          </>
        );

      case 'holiday':

        const holidayLeadForDisplay = {
          ...holidayLeadObj,
          preferredTravelDate:
            formatHolidayDateForDisplay(
              holidayLeadObj.preferredTravelDate
            )
        };
        return (
          <>
            {(
              console.log("History to pass to HistoryHover:", LeadObj.histories),
              <LeadHolidays
                ref={holidayRef}
                holidayLeadObj={holidayLeadForDisplay}
                setHolidayLeadObj={setHolidayLeadObj}
                cities={cities}
                handleChange={handleChange}
                histories={leadObj.histories || []}
                mode={mode}   // PASS MODE

                isUpdate={isUpdateMode} // fallback to empty array
              // readOnly={readOnly}

              />


            )}
          </>
        );
      default:
        return null;
    }
  };




  const validateServiceForm = (errs) => {
    try {

      let isBasicFormValid = true;
      let isServiceFormValid = true;
      if (Object.keys(errs).length > 0) {
        setErrors(errs);
        setIsDashboardLoading(false);
        setShowPopup(true);
        isBasicFormValid = false;

      }

      switch (selectedLeadName.toLowerCase()) {

        case "holiday": {
          const isValid = holidayRef.current?.validate();

          if (!isValid) {
            setIsDashboardLoading(false);
            setShowPopup(true);
            isServiceFormValid = false;
          }

          break;
        }

        default:
          break;
      }

      return (isBasicFormValid && isServiceFormValid);

    } catch (error) {
      console.error("Service validation failed:", error);
      setShowPopup(true);
      return false;
    }
  };

  // Release V8 · Duplicate lead check (2026-12-22): one save at a time (a double click created two
  // leads), and a brand-new customer is checked against existing leads right before saving.
  const saveInProgressRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (saveInProgressRef.current) return;
    saveInProgressRef.current = true;
    setIsSaving(true);
    try {
      if (!isUpdateMode && !leadObj.leadID && leadObj.mobileNo) {
        const status = await onMobileChangeFocus(true);
        if (status === "duplicate") return; // existing leads are now shown: continue with one of them
        if (status === "error") return;     // could not check: do not risk a duplicate
      }
      await submitLead(e);
    } finally {
      saveInProgressRef.current = false;
      setIsSaving(false);
    }
  };

  // quoteRequest: { sent, message } from the server, when a quote was requested with this save
  const showLeadSaved = (savedText, quoteRequest) =>
    showMessage(leadSavedMessage(savedText, quoteRequest),
      quoteRequest && !quoteRequest.sent ? MESSAGE_TYPES.WARNING : MESSAGE_TYPES.INFO);

  const submitLead = async (e) => {

    debugger;

    setIsDashboardLoading(true);
     
    e.preventDefault();
    const fNameError = validateBeforeSubmit(leadObj.fName, "First Name");
    const lNameError = validateBeforeSubmit(leadObj.lName, "Last Name");
    const mobileNoError = validateBeforeSubmit(leadObj.mobileNo, "Mobile Number");
    // Release V8: the country code is required and must be one of the country master's codes
    const pickedCode = (leadObj.mobileCountryCode || '').trim();
    const mobileCountryCodeError = !pickedCode
      ? "Country Code is required"
      : (mobileCountryCode.length > 0 && !mobileCountryCode.some(c => c.mobileCode?.trim() === pickedCode))
        ? "Choose a Country Code from the list"
        : "";
    // const emailIdError = validateBeforeSubmit(leadObj.emailId, "Email Address");           .........comment because email not cumpulsory while generating new lead 
    const titleError = validateBeforeSubmit(leadObj.title, "Title");
    const genderError = validateBeforeSubmit(leadObj.gender, "Gender");
    const followUpDateError = validateBeforeSubmit(leadObj.followUpDate, "Follow up Date");

    const errs = validate();
    if (fNameError) errs.fName = fNameError;
    if (lNameError) errs.lName = lNameError;
    if (mobileNoError) errs.mobileNo = mobileNoError;
    if (mobileCountryCodeError) errs.mobileCountryCode = mobileCountryCodeError;
    // if (emailIdError) errs.emailId = emailIdError;      .........comment because email not cumpulsory while generating new lead 
    if (titleError) errs.title = titleError;
    if (genderError) errs.gender = genderError;
    if (followUpDateError) errs.followUpDate = followUpDateError;
    // if (returnDateError) errs.returnDate = returnDateError;

    // Validate the selected service form
    // if (!validateServiceForm(errs)) {
    //   return;
    // }


    // 1. Validate existing Lead and Service fields
    const isFormValid = validateServiceForm(errs);

    // 2. Validate Package Preferences only for FIT + Request Quote
    let isPackageValid = true;

    if (isFITQuoteRequested) {
      isPackageValid =
        holidayRef.current?.validatePackagePreference() ?? false;
    }

    const noteError = changeNoteError(isFITQuoteRequested, quoteSentCount, quoteChangeNote);
    setQuoteNoteError(noteError);

    // 3. Stop submission if any validation fails
    if (!isFormValid || !isPackageValid || noteError) {
      setIsDashboardLoading(false);

      if (!isPackageValid) {
        setShowPopup(true);
      }

      return;
    }

    // Remove empty errors (fields without error)
    Object.keys(errs).forEach((key) => {
      if (!errs[key]) delete errs[key];
    });
    setErrors(errs);

    // Final check: Only submit if no errors
    if (Object.keys(errs).length === 0) {
      console.log("Form Submitted:", leadObj);
    }

    try {
      // written by Priyanka
     
      if (isUpdateMode) {   //Update mode 

        const deepLeadCopy = cloneDeep(leadObj);

        switch (selectedLeadName.toLowerCase()) {
          case "visa":
            debugger;
          
               visadObj.updatedBy_UserID = currentUser?.user?.userId;
            
            debugger;
            const deepVisaCopy = cloneDeep(visadObj);
            deepLeadCopy.category = { ...deepVisaCopy }; //  attach visa data
            break;

          case "air ticketing":
            debugger;
         
               airTicketingdObj.updatedBy_UserID = currentUser?.user?.userId;
             

            const deepAirTicketingCopy = cloneDeep(airTicketingdObj);
            deepLeadCopy.category = { ...deepAirTicketingCopy };;
            break;

          case "car rentals":
            debugger;
       
              carLeaddObj.updatedBy_UserID = currentUser?.user?.userId;
           
            const deepCarRentalsCopy = cloneDeep(carLeaddObj);
            deepLeadCopy.category = { ...deepCarRentalsCopy };;
            break;

          case "holiday":

            debugger;
            holidayLeadObj.preferredTravelDate = formatHolidayDateForApi(holidayLeadObj.preferredTravelDate);

            holidayLeadObj.updatedBy_UserID = currentUser?.user?.userId;

            holidayLeadObj.fITDomRequestForQuotation = isFITQuoteRequested;
            holidayLeadObj.quoteChangeNote = isFITQuoteRequested ? quoteChangeNote.trim() : "";
            console.log("FIT Domestic Flag Check :", holidayLeadObj.fITDomRequestForQuotation );
            
            const deepHolidayLeadObj = cloneDeep(holidayLeadObj);
            deepLeadCopy.category = { ...deepHolidayLeadObj };;
            break;


          default:
            debugger;
            deepLeadCopy.category = { ...getEmptyLeadObj() };
            console.warn("Unknown lead type:", selectedLeadName);
            break;

        }

        debugger;
        console.log("Final Lead Obj to Update:", deepLeadCopy);
        console.log("upate api...", `${updateLeadApi}/${deepLeadCopy.leadID}`);

        debugger;
        // Release V8 · Competitor losses: the login token tells the API who saved (the API does not require it)
        const response = await axios.post(updateLeadApi, deepLeadCopy, { headers: { "Content-Type": "application/json", ...(sessionUser?.token ? { Authorization: `Bearer ${sessionUser.token}` } : {}) } });


        console.log("Updated lead:", response.data);


        deepLeadCopy.category.status = deepLeadCopy.leadStatus; // Update the category with the response data
        showLeadSaved("Lead updated", response.data?.quoteRequest);
        //onSaveSuccess(response.data.result);
        //         if (typeof onSaveSuccess === "function") {
        //     onSaveSuccess(response.data.result);
        // } // Call the callback function after successful update

        console.log("Callback type:", typeof onSaveSuccess);

        if (typeof onSaveSuccess === "function") {
          onSaveSuccess(response.data.result);
        } else {
          console.error("onSaveSuccess is null.");
        }

        // Close the modal after successful update
        onClose();
        navigate(afterSaveRoute); // Navigate after operation (Call Outreach: back to My calls)

      } else {  //New lead Created mode

        debugger;
        leadObj.createdBy_UserID ||= currentUser?.user?.userId;
        leadObj.assigneeTo_UserID ||= currentUser?.user?.userId;

        // deep copies
        const deepCopy = cloneDeep(leadObj);
        // Release V8 · Duplicate lead check: never save a blank country code
        deepCopy.mobileCountryCode = (deepCopy.mobileCountryCode || '').trim() || '+91';



        // switch for category
        switch (selectedLeadName.toLowerCase()) {
          case "visa":
            // assign user IDs
            visadObj.createdBy_UserID ||= currentUser?.user?.userId;
            visadObj.assigneeTo_UserID ||= currentUser?.user?.userId;
            // visadObj.updatedBy_UserID ||= currentUser?.user?.userId;
            const deepVisaCopy = cloneDeep(visadObj);
            deepCopy.category = { ...deepVisaCopy };
            break;

          case "air ticketing": // lowercase because of .toLowerCase()
            airTicketingdObj.createdBy_UserID ||= currentUser?.user?.userId;
            airTicketingdObj.assigneeTo_UserID ||= currentUser?.user?.userId;
            // airTicketingdObj.updatedBy_UserID ||= currentUser?.user?.userId;
            const deepAirTicketingCopy = cloneDeep(airTicketingdObj);
            deepCopy.category = { ...deepAirTicketingCopy };
            break;

          case "car rentals": // lowercase because of .toLowerCase()
            carLeaddObj.createdBy_UserID ||= currentUser?.user?.userId;
            carLeaddObj.assigneeTo_UserID ||= currentUser?.user?.userId;
            // carLeaddObj.updatedBy_UserID ||= currentUser?.user?.userId;
            const deepCarRentalsCopy = cloneDeep(carLeaddObj);
            deepCopy.category = { ...deepCarRentalsCopy };
            break;

          case "holiday": // lowercase because of .toLowerCase()

            holidayLeadObj.createdBy_UserID ||= currentUser?.user?.userId;
            holidayLeadObj.assignee_UserID ||= currentUser?.user?.userId;
            // holidayLeadObj.updatedBy_UserID ||= currentUser?.user?.userId;
            holidayLeadObj.preferredTravelDate = formatHolidayDateForApi(holidayLeadObj.preferredTravelDate);
            holidayLeadObj.fITDomRequestForQuotation = isFITQuoteRequested;
            holidayLeadObj.quoteChangeNote = isFITQuoteRequested ? quoteChangeNote.trim() : "";
            console.log("fITDomRequestForQuotation Flage set for Create: ", holidayLeadObj.fITDomRequestForQuotation);
            const deepHolidayLeadCopy = cloneDeep(holidayLeadObj);
            deepCopy.category = { ...deepHolidayLeadCopy };
            console.log("Checkbox state:", requestQuoteForFIT);
            console.log("Holiday Lead Obj to be sent...", deepCopy.category);
            break;

          default:
            debugger;
            deepCopy.category = { ...getEmptyLeadObj() };
            console.warn("Unknown lead type:", selectedLeadName);
            break;
        }

        debugger;
        console.log("New Lead Obj...", deepCopy);
        console.log("Payload being sent:", JSON.stringify(deepCopy, null, 2));

        debugger;
        await axios.post(generateLEadAPI, deepCopy, {
          headers: { "Content-Type": "application/json", ...(sessionUser?.token ? { Authorization: `Bearer ${sessionUser.token}` } : {}) }
        }).then(async (response) => {
          console.log("Lead created successfully:", response.data);
          // Release V8 · Custom reminders: now the lead has an ID (never throws: the lead itself is saved)
          const reminderProblem = await reminderRef.current?.saveHeldReminders(response.data?.leadID);
           setIsDashboardLoading(false);
          if (reminderProblem) {
            showMessage(`${leadSavedMessage("Lead saved", response.data?.quoteRequest)}\nIts reminders were not saved: ${reminderProblem} Please open the lead and add them again.`, MESSAGE_TYPES.WARNING);
          } else {
            showLeadSaved("Lead saved", response.data?.quoteRequest);
          }
          navigate(afterSaveRoute); // Navigate after operation (Call Outreach: back to My calls)
        }).catch(async (error) => {
          console.error("Error saving lead:", error);
          setIsDashboardLoading(false);
          if (error?.response?.status === 409) {
            // Release V8 · Duplicate lead check: the server found this number; show its leads and
            // stay on the form so the user can continue with the existing customer
            showMessage(error.response.data?.message || "This mobile number already exists.", MESSAGE_TYPES.WARNING);
            await onMobileChangeFocus(null);
            return;
          }
          showMessage(error?.response?.data?.message || "Error while saving lead.", MESSAGE_TYPES.ERROR);
          navigate(afterSaveRoute); // as before: leave the form after other errors
        }).finally(() => {

          setIsDashboardLoading(false);
          // Any cleanup or final actions
        });


      }
    } catch (error) {
        setIsDashboardLoading(false);
      debugger;
      console.error("Error saving lead:", error);
      showMessage(error?.response?.data?.message || "Error while saving lead.", MESSAGE_TYPES.ERROR);
    }
  };
  return (

    <div className={`${fullWidth ? "w-full" : "w-full lg:w-3/4 mx-auto"} p-4 sm:p-6 pb-20 sm:pb-20 bg-white shadow-lg rounded-xl`}>
      {/* <fieldset disabled={readOnly}> */}

     <LoadingOverlay visible={isDashboardLoading}/>

      <h2 className='text-2xl font-bold mb-2 text-center text-blue-600'>{formHeader}</h2>

      {/* Release V8: who created this enquiry and who owns it now (from the enquiry's own table),
          on the right, one below the other */}
      <div className='flex flex-wrap items-center justify-between gap-3 mb-4'>
        {/* Release V9 · FIT quote requests: only a FIT lead that was saved has a number */}
        {selectedLeadName === "Holiday" && holidayLeadObj?.ftNumber && (
          <p className='flex items-center gap-2 text-sm text-gray-600'>
            FT number
            <span className='rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-semibold tracking-wide text-blue-800'>{holidayLeadObj.ftNumber}</span>
          </p>
        )}
        <dl className='ml-auto grid grid-cols-[auto_auto] gap-x-2 gap-y-1 text-sm'>
          <dt className='text-gray-500 text-right'>Lead created by</dt>
          <dd className='font-semibold text-gray-800'>{nameOfUser(enquiryCreatorId)}</dd>
          <dt className='text-gray-500 text-right'>Current owner</dt>
          <dd className='font-semibold text-blue-700'>{nameOfUser(enquiryOwnerId)}</dd>
        </dl>
      </div>

      {/* Customer Details */}
      {/* <fieldset disabled={readOnly}> */}
      <div className='border border-gray-300 bg-gray-50 rounded-lg p-4 mb-6'>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 border-b pb-3 sm:pb-2">
          <h3 className='text-lg font-semibold text-gray-800 mb-2 sm:my-4'>Customer Details</h3>
          {/* <div className="flex flex-col items-start gap-1"> */}
          <div className="flex flex-col gap-1">

            <div className="grid grid-cols-[auto_1fr] sm:grid-cols-[120px_1fr] gap-y-2 gap-x-2 items-center">

              {/* Status */}
              <label className="text-right font-medium text-gray-700">
                Status:
              </label>

              {isViewMode ? (
                <ViewSelect value={selectedStatus?.statusName || ""} />
              ) : (
                <select
                  name="leadStatus"
                  value={leadObj.leadStatus || 1}
                  onChange={handleChangeStatusReason}
                  disabled={!isUpdateMode || isUncategorised}
                  className={`border-2 rounded-lg px-3 py-2 focus:outline-none transition-all duration-200
                        ${border} ${ring} ${bg}
                        ${!isUpdateMode || isUncategorised ? "bg-gray-100 cursor-not-allowed" : ""}
                      `}
                >
                  {leadStatusMasterList?.map((lStatus) => (
                    <option key={lStatus.id} value={lStatus.id}>
                      {lStatus.statusName}
                    </option>
                  ))}
                </select>
              )}

              {/* Reason */}
              {isViewMode &&
                (selectedStatus?.id === Constants.LeadStatus.Lost ||
                  selectedStatus?.id === Constants.LeadStatus.Postponed) && (
                  <>
                    <label className="text-right font-medium text-gray-700">
                      Reason:
                    </label>

                    <span className="border border-gray-200 bg-gray-100 rounded-lg p-2 w-full">
                      {lead?.reasonDescription}
                    </span>
                  </>
                )}
            </div>


          </div>
          {/* {/* 👇 SHOW SELECTED REASON BELOW STATUS */}

          {/* <div className="text-sm text-gray-600 ml-16">
            Reason: <span className="font-medium">
              {lead?.reasonDescription?.trim()
                ? lead.reasonDescription
                : "Not provided"}
            </span>
          </div> */}

          <LeadStatusReason
            isOpen={statusReason}
            // onClose={() => setStatusReason(false)}
            onClose={handleCancelReason}
            onSave={handleSaveReason}
            handleChange={handleChange}
            handleLostPosteponedRemarkChange={handleLostPosteponedRemarkChange}
            leadCategory={selectedLeadName}
            statusId={selectedStatusId}   // Pass updated status state for reason list 
          />
        </div>

        {/* <div className='flex gap-4 mb-4'>
          <div className='flex flex-col flex-1'>

            <label className='label-style'>Mobile Number<span className="text-red-500 text-lg leading-none"> *</span></label>
            {isViewMode ? (
              <ViewField value={leadObj.mobileNo} />
            ) : (
              <input
                name='mobileNo'
                placeholder='Mobile Number'
                onBlur={handleMobileBlur}
                onChange={handleChange}
                value={leadObj.mobileNo || ''}
                maxLength={10}
                disabled={isCheckingMobile}
                className={`border-highlight ${errors.mobileNo ? "border-red-500" : ""} ${isCheckingMobile ? "cursor-wait opacity-70" : ""}`}
              />
            )}
            {errors.mobileNo && !isViewMode && <p className="text-red-500 text-sm">{errors.mobileNo}</p>}
          </div>
          <div className='flex flex-col flex-1'>
            <label className='label-style'>Email</label>
            {isViewMode ? (
              <ViewField value={leadObj.emailId} />
            ) : (
              <input name='emailId' placeholder='Email Address' type='email' onChange={handleChangeforDropdown} value={leadObj.emailId || ''} className={`border-highlight ${errors.emailId ? "border-red-500" : ""}`} />
            )}
            {errors.emailId && !isViewMode && <p className="text-red-500 text-sm">{errors.emailId}</p>}
            {/* change onChange from handleChange  to handleChangeforDropdown to update it in null conditon  */}
        {/* </div>
        </div> */}
        {/* Release V8 · WhatsApp: on phones Mobile and Email stack, so the number and its WhatsApp button have room */}
        <div className='flex flex-col sm:flex-row gap-4 mb-4'>
          <div className='flex flex-col flex-1 min-w-0'>
            <label className='label-style'>Mobile Number<span className="text-red-500 text-lg leading-none"> *</span></label>
            {/* {isViewMode ? (
              <ViewField value={leadObj.mobileNo ? `${selectedCountryCode} ${leadObj.mobileNo}` : ''} />
            ) : ( */}
            {isViewMode ? (
              <div className='flex flex-wrap items-center gap-2 min-w-0'>

                {/* Country Code Box */}
                <div className='w-20 shrink-0'>
                  <ViewField value={leadObj.mobileCountryCode || '+91'} />
                </div>

                {/* Country Name - No Box */}
                {selectedMobileCountry?.countryName && (
                  <span
                    className='text-sm text-gray-600 truncate max-w-[90px] shrink-0'
                    title={selectedMobileCountry.countryName}
                  >
                    {selectedMobileCountry.countryName}
                  </span>
                )}

                {/* Mobile Number Box */}
                <div className='flex-1 min-w-[120px]'>
                  <ViewField value={leadObj.mobileNo || ''} />
                </div>

                {/* Release V8 · WhatsApp: open a chat with this lead (app, WhatsApp Web or download) */}
                <WhatsAppButton countryCode={selectedCountryCode} mobileNo={leadObj.mobileNo} name={leadDisplayName} token={sessionUser?.token} withLabel alwaysShow />

              </div>
            ) : (
              <div className='flex flex-wrap items-center gap-2 min-w-0'>

                {/* Country code box + list */}
                <div className='relative shrink-0' ref={codeDropdownRef}>
                  {console.log("Selected Country Code:", selectedCountryCode)}
                  {console.log("Code Search:", codeSearch)}
                  {console.log("Is Code Open:", isCodeOpen)}
                  <input
                    type='text'
                    placeholder='Code'
                    autoComplete='off'
                    value={isCodeOpen ? codeSearch : selectedCountryCode}
                    onFocus={() => { if (!isNumberLocked) setIsCodeOpen(true); }}
                    onChange={(e) => { setCodeSearch(e.target.value); setIsCodeOpen(true); }}
                    disabled={isCheckingMobile || isNumberLocked}
                    title={isNumberLocked ? 'To change this number, go to Phone Book.' : undefined}
                    className={`border-highlight !w-20${isNumberLocked ? " bg-gray-100 text-gray-500 cursor-not-allowed" : ""}${errors.mobileCountryCode ? " border-red-500" : ""}`}
                  />



                  {isCodeOpen && (
                    <ul className='absolute left-0 top-full mt-1 z-50 w-72 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1'>
                      {filteredCountryCodes.length === 0 ? (
                        <li className='px-4 py-2 text-sm text-gray-500'>No country found</li>
                      ) : (
                        filteredCountryCodes.map(c => (
                          <li
                            key={c.id}
                            onMouseDown={(e) => { e.preventDefault(); handleCountryCodeSelect(c); }}
                            className={`flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm hover:bg-gray-100
                              ${c.id === selectedMobileCountry?.id ? 'bg-blue-50' : ''}`}
                          >
                            <span className='truncate text-gray-700'>{c.countryName}</span>
                            <span className='font-semibold text-gray-800 shrink-0'>{c.mobileCode?.trim()}</span>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>

                {/* Selected country name - box ke bahar */}
                {selectedMobileCountry?.countryName && (
                  <span className='text-sm text-gray-600 truncate max-w-[90px] shrink-0' title={selectedMobileCountry.countryName}>
                    {selectedMobileCountry.countryName}
                  </span>
                )}

                {/* Mobile number - same as before */}
                <input
                  name='mobileNo'
                  placeholder='Mobile Number'
                  onBlur={handleMobileBlur}
                  onChange={handleChange}
                  value={leadObj.mobileNo || ''}
                  maxLength={10}
                  disabled={isCheckingMobile || isNumberLocked}
                  title={isNumberLocked ? 'To change this number, go to Phone Book.' : undefined}
                  className={`border-highlight flex-1 min-w-[120px]${isNumberLocked ? " bg-gray-100 text-gray-500 cursor-not-allowed" : ""} ${errors.mobileNo ? "border-red-500" : ""} ${isCheckingMobile ? "cursor-wait opacity-70" : ""}`}
                />

                {/* Release V8: locked number (editing a lead, or an existing customer picked) */}
                {isNumberLocked && (
                  <Lock size={15} className="shrink-0 text-gray-500" aria-label="Number locked" title="To change this number, go to Phone Book." />
                )}

                {/* Release V8 · WhatsApp: always shown; greyed out until a number is typed */}
                <WhatsAppButton countryCode={selectedCountryCode} mobileNo={leadObj.mobileNo} name={leadDisplayName} token={sessionUser?.token} withLabel alwaysShow />
              </div>
            )}
            {errors.mobileCountryCode && !isViewMode && <p className="text-red-500 text-sm">{errors.mobileCountryCode}</p>}
            {errors.mobileNo && !isViewMode && <p className="text-red-500 text-sm">{errors.mobileNo}</p>}
            {/* Release V8 · Phone Book access: an existing customer's number is changed only in Phone Book */}
            {/* Release V8: the number is locked when editing a lead or after "Add new lead for …" */}
            {isNumberLocked && !isViewMode && (
              <p className="flex flex-wrap items-center gap-1 text-xs text-gray-500 mt-1">
                <Lock size={12} aria-hidden="true" />
                To change this number, go to Phone Book.
                {isExistingCustomerPicked && (
                <button
                  type="button"
                  onClick={handleNotThisCustomer}
                  className="font-semibold text-blue-700 hover:underline"
                  title="Clear this customer and type another person's number (your enquiry details stay)"
                >
                  Not this customer
                </button>
                )}
              </p>
            )}
          </div>

          <div className='flex flex-col flex-1'>
            <label className='label-style'>Email</label>
            {isViewMode ? (
              <ViewField value={leadObj.emailId} />
            ) : (
              <input name='emailId' placeholder='Email Address' type='email' onChange={handleChangeforDropdown} value={leadObj.emailId || ''} className={`border-highlight ${errors.emailId ? "border-red-500" : ""}`} />
            )}
            {errors.emailId && !isViewMode && <p className="text-red-500 text-sm">{errors.emailId}</p>}
          </div>
        </div>

        <div className='grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3 sm:flex sm:gap-4 mb-4'>
          <div className='flex flex-col sm:w-28'>
            <label className='label-style'>Title<span className="text-red-500 text-lg leading-none"> *</span></label>
            {isViewMode ? (
              <ViewSelect value={leadObj.title} />
            ) : (
              <select name='title' value={leadObj.title?.trim() || ""} onChange={handleChange} className={`border-highlight ${errors.title ? "border-red-500" : ""}`}>
                <option value=''>Title</option>
                <option value='Mr.'>Mr.</option>
                <option value='Mrs.'>Mrs.</option>
                <option value='Ms.'>Ms.</option>
                <option value='Dr.'>Dr.</option>
                <option value='Prof.'>Prof.</option>
              </select>
            )}
            {errors.title && !isViewMode && <p className="text-red-500 text-sm">{errors.title}</p>}
          </div>
          <div className='flex flex-col flex-1'>
            <label className='label-style'>First Name<span className="text-red-500 text-lg leading-none"> *</span></label>
            {isViewMode ? (
              <ViewField value={leadObj.fName} />
            ) : (
              <input name='fName' placeholder='First Name' value={leadObj.fName || ''} onChange={handleChange} maxLength={30}
                className={`border-highlight ${errors.fName ? 'border-red-500' : ''}`} />
            )}
            {errors.fName && !isViewMode && <p className="text-red-500 text-sm">{errors.fName}</p>}
          </div>
          <div className='flex flex-col flex-1'>
            <label className='label-style'>Middle Name</label>
            {isViewMode ? (
              <ViewField value={leadObj.mName} />
            ) : (
              <input name='mName' placeholder='Middle Name' value={leadObj.mName || ''} onChange={handleChange} maxLength={30}
                className={`border-highlight ${errors.mName ? 'border-red-500' : ''}`} />
            )}
            {errors.mName && !isViewMode && <p className="text-red-500 text-sm">{errors.mName}</p>}
          </div>
          <div className='flex flex-col flex-1'>
            <label className='label-style'>Last Name<span className="text-red-500 text-lg leading-none"> *</span></label>
            {isViewMode ? (
              <ViewField value={leadObj.lName} />
            ) : (
              <input name='lName' placeholder='Last Name' value={leadObj.lName || ''} onChange={handleChange} maxLength={30}
                className={`border-highlight ${errors.lName ? 'border-red-500' : ''}`} />
            )}
            {errors.lName && !isViewMode && <p className="text-red-500 text-sm">{errors.lName}</p>}
          </div>
        </div>

        {/* Birthdate + Gender + City + Area: two per row on phones */}
        <div className='grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3 sm:flex sm:gap-4 mb-4'>
          {/* Birthdate */}
          <div className='flex flex-col flex-1'>
            <label className='label-style'>Birthdate</label>
            {isViewMode ? (
              <DateViewField value={leadObj.birthDate} />
            ) : (
              <input
                type='date'
                className={`border-highlight`}
                name='birthDate'
                onChange={handleChange}
                value={leadObj.birthDate}
              />
            )}
          </div>

          {/* Gender */}
          <div className='flex flex-col flex-1'>
            <label className='label-style'>Gender<span className="text-red-500 text-lg  leading-none"> *</span></label>
            {isViewMode ? (
              <ViewSelect value={leadObj.gender} />
            ) : (
              <select
                value={leadObj.gender?.trim() || ""}
                className={`border-highlight ${errors.gender ? "border-red-500" : ""}`}
                name='gender'
                onChange={handleChange}
              >
                <option value=''>Select Gender</option>
                <option value='Male'>Male</option>
                <option value='Female'>Female</option>


              </select>
            )}
            {errors.gender && !isViewMode && <p className="text-red-500 text-sm">{errors.gender}</p>}
          </div>
          {/* City */}
          <div className="flex flex-col flex-1">
            <label className="label-style">City</label>
            {isViewMode ? (
              <ViewSelect value={leadObj.city} />
            ) : (
              <select
                className={`border-highlight`}
                // className="w-full border border-gray-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
                name="city"
                value={leadObj.city?.trim() || ""}
                onChange={handleChange}
              >
                <option value="">Select City</option>
                {Object.keys(cityAreas).map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Area */}
          <div className="flex flex-col flex-1">
            <label className="label-style">Area</label>
            {isViewMode ? (
              <ViewSelect value={leadObj.area} />
            ) : (
              <select
                className={`border-highlight`}
                // className="w-full border border-gray-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
                name="area"
                value={leadObj.area?.trim() || ""}
                onChange={handleChange}
                disabled={!leadObj.city} // disable until city selected
              >
                <option value="">Select Area</option>
                {leadObj.city &&
                  cityAreas[leadObj.city || []].map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
              </select>
            )}
          </div>
        </div>

      </div>
      {/* </fieldset> */}
      {/* Render Table for exisitng leads with the matching phone no. */}
      {/* Opened from a reminder (existing lead): the inline list, as before */}
      {isLeadsForPhoneVisible && isUpdateMode && (
        <div>
          <div>
            <LeadsTableForExistingPhone
              followLeads={leadsForPhoneNumber}
            ></LeadsTableForExistingPhone>
          </div>
          {isGenerateNewLeadAllowed && (
            <div className='text-center my-4'>
              <button
                onClick={handleContinueWithNewLead}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg transition">
                Continue with New Lead
              </button>
            </div>
          )}
        </div>
      )}
      {/* Release V8 · Duplicate lead check: new lead → a dialog over the form; the form behind it is kept */}
      {isLeadsForPhoneVisible && !isUpdateMode && (() => {
        const owner = leadsForPhoneNumber[0]?.mainLead;
        const ownerName = owner
          ? [owner.title, owner.fName, owner.lName].map(p => String(p ?? '').trim()).filter(Boolean).join(' ')
          : '';
        const ownerLabel = ownerName || 'this customer';
        const ownerPhone = [(owner?.mobileCountryCode || '').trim() || '+91', owner?.mobileNo || leadObj.mobileNo]
          .filter(Boolean).join(' ');
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="duplicate-mobile-title"
            onKeyDown={(e) => { if (e.key === 'Escape') handleChangeMobileNumber(); }}
          >
            <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
              <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-4 pb-3 border-b">
                <div className="min-w-0">
                  <h3 id="duplicate-mobile-title" className="text-lg font-semibold text-gray-800">
                    Mobile number already exists
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">
                    <span className="font-medium text-gray-800">{ownerPhone}</span> belongs to{' '}
                    <span className="font-medium text-gray-800">{ownerLabel}</span>.
                    {' '}A mobile number can have only one customer.
                    {selectedLeadName ? ` Your ${selectedLeadName} details are kept.` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleChangeMobileNumber}
                  aria-label="Close and change the mobile number"
                  className="shrink-0 text-gray-500 hover:text-gray-800 text-2xl leading-none px-2"
                >
                  ×
                </button>
              </div>

              <div className="overflow-y-auto px-2 sm:px-4 py-3">
                <LeadsTableForExistingPhone followLeads={leadsForPhoneNumber} />
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-end gap-2 sm:gap-3 px-4 sm:px-6 py-3 border-t bg-gray-50 rounded-b-xl">
                <button
                  type="button"
                  onClick={handleChangeMobileNumber}
                  className="bg-white hover:bg-gray-100 text-blue-700 border border-blue-600 font-semibold py-2 px-4 rounded-lg transition"
                >
                  Use a different mobile number
                </button>
                {isGenerateNewLeadAllowed && (
                  <button
                    type="button"
                    autoFocus
                    onClick={handleContinueWithNewLead}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg transition"
                  >
                    Add new lead for {ownerLabel}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* Lead Details */}
      {/* Release V8 · Duplicate lead check: for a new lead the form stays behind the dialog, so nothing is lost */}
      {(!isLeadsForPhoneVisible || !isUpdateMode) && (
        <div>

          <h3 className='text-lg font-semibold text-gray-800 mb-4 border-b pb-2'>Leads Details</h3>
          {/* <fieldset disabled={readOnly}> */}
          <div className='grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3 sm:flex sm:gap-4'>
            <div className='flex flex-col flex-1'>
              <label className='label-style'>Enquiry Mode</label>
              {isViewMode ? (
                <ViewSelect value={selectedEnquiryMode} />
              ) : (

                <select name="enquiryMode" value={leadObj.enquiryMode || ""}
                  onChange={handleChangeforDropdown}
                  className='border-highlight'>
                  <option value="">Select Mode</option>
                  {/* {enquiryModes.map(boy => <option key={boy} value={boy}>

                  {boy}


                </option>)} */}
                  {enquiryMode.map((enqmodes) => (
                    <option key={enqmodes.id} value={(enqmodes.id)}>
                      {enqmodes.enquiryMode}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className='flex flex-col flex-1'>
              <label className='label-style'>Enquiry Source</label>
              {isViewMode ? (
                <ViewSelect value={selectedEnquirySource} />
              ) : (


                <select name="enquirySource" value={leadObj.enquirySource} onChange={handleChangeforDropdown} className='border-highlight'>
                  <option value="">Select Source</option>
                  {/* {enquirySources.map(cat => <option key={cat} value={cat}>


                {cat}

              </option>)} */}
                  {enquirySource.map((enqSource) => (
                    <option key={enqSource.id} value={(enqSource.id)}>
                      {enqSource.enquirySource}
                    </option>
                  ))}

                </select>
              )}
            </div>
            {/* Customer Type */}
            <div className='flex flex-col flex-1 max-sm:col-span-full'>
              <label className="font-medium text-gray-600 mb-1 block">Customer Type</label>
              {isViewMode ? (
                <ViewSelect value={selectedCustomerType} />
              ) : (
                <select
                  // className="w-full border border-gray-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  name="customerType"
                  value={leadObj.customerType}
                  onChange={handleChangeforDropdown}
                  className={`border-highlight`}
                >
                  <option value="">Select Type</option>
                  {customerType.map((custType) => (
                    <option key={custType.id} value={(custType.id)}>
                      {custType.customerType}
                    </option>
                  ))}

                </select>
              )}
            </div>
          </div>
          {/* </fieldset> */}
          <div className='flex gap-4 mt-4'>
            <div className='flex flex-col flex-1'>
              <label className='label-style'>Category<span className="text-red-500 text-lg leading-none"> *</span></label>
              {isViewMode || isEditMode ? (
                <ViewSelect value={selectedCategory} />
              ) : (
                // {/* <fieldset disabled={readOnly}> */}
                <select
                  name="category"
                  value={leadObj.fK_LeadCategoryID || ''}
                  onChange={handleChangeForCategory}
                  className='border-highlight'>
                  <option value=''>Select Category</option>
                  {Object.entries(leadCategoriesByUserIdList).map(([key, val]) => (
                    <option key={key} value={Number(key)}>{val}</option>
                  ))}
                </select>
                // {/* </fieldset> */}
              )}
            </div>
          </div>

          {/* Render dynamic fields */}
          <div className='mt-4'>{renderCategoryFields()}</div>
          {/* <fieldset disabled={readOnly}> */}

          {/* Release V9 · FIT quote requests: Domestic and International */}
          {isFITQuoteAvailable && (isQuoteModuleOn || !isViewMode) && (
            <LeadQuoteRequest
              holidayLeadId={isQuoteModuleOn ? holidayLeadObj.holidayLeadID : null}
              hint={!isQuoteModuleOn && holidayLeadObj.holidayLeadID ? "If a quote was already requested, tick it again only when you need a revised one." : ""}
              ftNumber={holidayLeadObj.ftNumber}
              tripType={holidayLeadObj.tripType}
              token={sessionUser?.token}
              isViewMode={isViewMode}
              isRequested={requestQuoteForFIT}
              onRequestedChange={(checked) => { setRequestQuoteForFIT(checked); setQuoteNoteError(""); }}
              note={quoteChangeNote}
              onNoteChange={(text) => { setQuoteChangeNote(text); setQuoteNoteError(""); }}
              noteError={quoteNoteError}
              onSentCountChange={setQuoteSentCount}
              isShownFirst={startWithQuoteRequest}
            />
          )}

          {/* On phones and tablets the follow-up date comes first, then the button */}
          <div className="flex flex-col-reverse lg:flex-row lg:justify-between lg:items-start mt-6 gap-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
              {!isViewMode && (
                <>
                  {/* Generate / Update Lead Button */}
                  <button
                    onClick={handleSubmit}
                    disabled={!selectedLeadName || isSaving || (!isUpdateMode && isLeadsForPhoneVisible)}
                    className={`shrink-0 font-semibold py-2 px-4 rounded-lg transition ${!selectedLeadName || isSaving || (!isUpdateMode && isLeadsForPhoneVisible)
                      ? "bg-gray-200 cursor-not-allowed"
                      : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                  >
                    {isEditMode ? "Update Lead" : "Generate Lead"}
                  </button>
                </>
              )}
            </div>

            {/* Follow Up Date */}
            <div className="flex flex-col items-start">
              <div className="flex items-start gap-2">
                <label
                  htmlFor="followUpDate"
                  className=" mt-2  font-medium text-gray-600 whitespace-nowrap"
                >
                  <span className="text-red-500 text-lg leading-none">*</span>
                  {" "}Follow Up Date :
                </label>

                {/* <div className="flex flex-col justify-start leading-none"> */}
                {isViewMode ? (
                  <DateViewField value={leadObj.followUpDate} />
                ) : (
                  <div className="flex flex-col">
                    <input
                      type="date"
                      id="followUpDate"
                      name="followUpDate"
                      value={leadObj.followUpDate || ""}
                      onChange={handleChange}
                      onBlur={() => {
                        if (!leadObj.followUpDate) return;

                        const selectedDate = new Date(
                          `${leadObj.followUpDate}T00:00:00`
                        );
                        const tomorrow = new Date();
                        tomorrow.setHours(0, 0, 0, 0);
                        tomorrow.setDate(tomorrow.getDate() + 1);

                        if (selectedDate < tomorrow) {
                          setLeadObj((prev) => ({
                            ...prev,
                            followUpDate: "",
                          }));
                          setErrors((prev) => ({
                            ...prev,
                            followUpDate: "Invalid — Date must be tomorrow or later",
                          }));
                        }
                      }}
                      min={new Date(Date.now() + 86400000)
                        .toISOString()
                        .split("T")[0]}
                      className={`border-highlight ${errors.followUpDate ? "border-red-500" : ""
                        }`}
                      required
                    />
                    {errors.followUpDate && (
                      <p className="text-red-500 text-sm mt-1 justify-right">
                        {errors.followUpDate}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>


          {/* </fieldset> */}
          {/* <div className='text-right'>

            {errors.followUpDate && !isViewMode && (<p className="text-red-500 text-sm mt-1 justify-right">{errors.followUpDate}</p>)}

            {/* {errors.FollowUpDate && (<p className="text-red-500 text-sm mt-1 justify-right">{errors.FollowUpDate}</p>)} */}

          {/* </div> */}

          {/* Footer */}

          {/* Popup / Modal */}
          <MessageBox
            show={showPopup}
            type={"WARNING"} // "WARNING" | "ERROR" | "INFO"
            message="Please fill all required details before submitting."
            onClose={() => setShowPopup(false)}
          // onClick={() => setShowPopup(false)}
          />
          {/* {
            showPopup && (
              <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
                <div className="bg-white p-6 rounded-lg shadow-lg text-center">
                  <h3 className="text-lg font-semibold mb-4">⚠️ Required Fields Missing</h3>
                  <p className="mb-4">Please fill all required details before submitting.</p>
                  <button
                    onClick={() => setShowPopup(false)}
                    className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
                  >
                    OK
                  </button>
                </div>
              </div>
            )
          } */}
        </div >
      )}

      {/* </fieldset> */}
      {/* Release V8 · Custom reminders: floating button, always on screen */}
      <LeadReminderButton ref={reminderRef} leadId={leadObj.leadID} token={sessionUser?.token}
        enquiryCategoryId={isUpdateMode ? lead?.fK_LeadCategoryID : null} enquiryId={isUpdateMode ? lead?.categoryId : null} />
      {isScreenLocked && (
        <div
          className="fixed inset-0 z-[9999] cursor-wait bg-black/5"
          aria-hidden="true"
        />
      )}
    </div>



  );
}
