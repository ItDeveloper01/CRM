import React, { useEffect } from "react";
import { useState } from 'react';
import "./LeadStyle.css";
import config from './config';
import { VISALeadObject } from "./Model/VisaLeadModel";
import HistoryHover from "./HIstoryHover";
import { get, set } from "lodash";
import { useMemo } from "react";
import { getEmptyPassportDetailsObj } from "./Model/PassportDetailsModel";
import PassportDetails from "./PassportDetails";
import { DateViewField, ViewField, ViewSelect } from "./ConstantComponent/ViewComponents";
import { getLabelById, getRadioValue } from "./utils/selectUtils";
import QuoteCalculator from "./paymentComponents/QuoteComponent";
import { use } from "react";
import axios from "axios";
import { MessageType } from "@microsoft/signalr";
import { useMessageBox } from "./Notification";
import { Type } from "lucide-react";
import { id } from "intl-tel-input/i18n";
import { data } from "react-router-dom";


const LeadVisa = ({ visadObj, setVisaLeadObj, histories, isUpdate, mode }) => {
    // countries,

    const isViewMode = mode === "view";
    const isEditMode = mode === "edit";
    const isCreateMode = mode === "create";


    // Memoize the histories array so reference doesn't change unnecessarily
    const memoHistories = useMemo(() => histories || [], [histories]);
    const memoIsUpdate = useMemo(() => isUpdate || false, [isUpdate]);
    const [passportDetailsObj, setPassportDetails] = useState(getEmptyPassportDetailsObj());
    const [purposeOfTravel, setPurposeOfTravel] = useState([]);
    const [visaType, setVisaType] = useState([]);
    const [noOfEntries, setNoOfEntries] = useState([]);
    const [countries, setCountries] = useState([]);

    const { showMessage } = useMessageBox();

    const getPurposeOfTravelListEndPoint = config.apiUrl + '/MasterData/GetTravelPurposeList';
    const getVisaTypeListEndPoint = config.apiUrl + '/MasterData/GetVisaTypeList';
    const getNoOfEntriesListEndPoint = config.apiUrl + '/MasterData/GetNoOfEntriesList';
    const getCountryListMasterEndPoint = config.apiUrl + '/MasterData/GetCountryList?fields=countryName';

    //to fetch country name and country code at a time 
    // const getCountryListMasterEndPoint = config.apiUrl + '/MasterData/GetCountryList?fields=countryName,countryCode';


    useEffect(() => {
        const fetchPurposeOfTrvelList = async () => {
            try {
                const purOfTravel = await axios.get(getPurposeOfTravelListEndPoint, {
                });
                setPurposeOfTravel(purOfTravel.data || []);
            }
            catch (error) {
                console.error("Error while Fetching Travel Purpose", error);
                showMessage({
                    type: MessageType.ERROR,
                    message: "Error fetching special requirements data.",
                });
            }
        };
        fetchPurposeOfTrvelList();


        const fetchVisaTypeList = async () => {
            try {
                const visaTypeList = await axios.get(getVisaTypeListEndPoint, {
                });
                setVisaType(visaTypeList.data || []);
            }
            catch (error) {
                console.error("Error while Fetching Visa Type", error);
                showMessage
                    ({
                        Type: MessageType.ERROR,
                        message: "Error fetching Visa type data.",
                    })

            }
        };
        fetchVisaTypeList();

        const fetchNoOfEntriesList = async () => {
            try {
                const noOfEntriesList = await axios.get(getNoOfEntriesListEndPoint, {})
                setNoOfEntries(noOfEntriesList.data || []);

            }
            catch (error) {
                console.error("Error while Fetching No Of Entries", error);
                showMessage
                    ({
                        Type: MessageType.ERROR,
                        message: "Error fetching No Of Entries data.",
                    })
            }
        };
        fetchNoOfEntriesList();


        //Fetch country list 
        const fetchCountryList = async () => {
            // debugger;
            try {
                const country = await axios.get(getCountryListMasterEndPoint, {});
                setCountries(country.data || []);
                console.log("Country api response:", country.data);
            }
            catch (error) {
                console.log("Error while fetching country list.");
                showMessage
                    ({
                        Type: MessageType.ERROR,
                        message: "Error fetching No Of Entries data.",
                    })

            }
        };
        fetchCountryList();



    }, []);



    const handleChange = (e) => {

        console.log("**********************IN VISA OBJECT   /**************************");
        console.log("Handle Change Called for Visa Obj  ");
        console.log("Visa Obj before change.....:", visadObj);
        console.log("Histories received....", histories);
        console.log("isUpdate flag....", isUpdate);


        debugger;
        const { name, value } = e.target;
        setVisaLeadObj(prev => ({
            ...prev,
            [name]: value
        }));

        console.log("Visa Obj.....:", visadObj);
    };

    useEffect(() => {
        console.log("Visa Obj in useEffect.....:", visadObj);
        console.log("Histories in useEffect.....:", histories);
        console.log("isUpdate flag....", isUpdate);
        if (memoIsUpdate) {
            console.log("In LeadVisa . Its an exisitng lead. Updating the passport details. ");


            setPassportDetails(prev => ({
                ...prev, // keep all other fields unchanged
                overseasInsurance: visadObj.overseasInsurance,
                passportValidity: visadObj.passportValidity,
                // visaStatus: visadObj.visaStatus,
                passportValidityDate: visadObj.passportValidityDate
            }));

            console.log("Updated Passport Details objects:", passportDetailsObj);
        }
        console.log("Visa Obj in useEffect.....:", visadObj);
        console.log("Histories in useEffect.....:", histories);
        console.log("isUpdate flag....", memoIsUpdate);

    }, [memoIsUpdate]);



    const onQuotePercentageChange = (value) => {

        debugger;
        //setVisaLeadObj(prev => ({ ...prev, discountPercent: value }));
        if (value !== undefined) {
            if (visadObj.quoteAmount != null && visadObj.quoteAmount !== 0) {
                const discountAmt = (visadObj.quoteAmount * value) / 100;
                setVisaLeadObj(prev => ({ ...prev, discountAmount: discountAmt, finalAmount: visadObj.quoteAmount - discountAmt }));
            }
        }

    };

    const onBaseAmountChange = (value) => {
        setVisaLeadObj(prev => ({ ...prev, quoteAmount: value }));
    };

    const onFinalAmountChange = (value) => {
        debugger;
        setVisaLeadObj(prev => ({ ...prev, finalAmount: value }));
    };

    const onDiscountAmountChange = (discPerc, discAmtValue) => {
        debugger;
        setVisaLeadObj(prev => ({ ...prev, discountAmount: discAmtValue }));
    };
    return (

        <div>
            <div className="flex gap-3 flex-wrap">
                {/* Country1 Dropdown */}
                <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Country 1</label>
                    {isViewMode ? (
                        <ViewSelect value={getLabelById(
                            countries,
                            visadObj.country1,
                            "countryName",
                            "countryName"
                        )} />
                    ) : (
                        <select
                            className={`border-highlight ${visadObj.country1 ? "selected" : ""}`}
                            name="country1"
                            value={visadObj?.country1 || ""}
                            onChange={handleChange}
                        >
                            <option value="">Select Country</option>
                            {countries.map((country) => (
                                <option key={country.countryName} value={country.countryName}>
                                    {country.countryName}
                                </option>
                            ))}


                                {/* To fetch countryName and Country code in drop down  */}
                            {/* {countries.map((country) => (
                                <option
                                    key={country.id}
                                    value={country.countryName}
                                >
                                    {country.countryName} ({country.countryCode})
                                </option>
                            ))} */}



                        </select>
                    )}
                </div>


                {/* Country2 Dropdown */}
                <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Country 2</label>
                    {isViewMode ? (
                        <ViewSelect value={getLabelById(
                            countries,
                            visadObj.country2,
                            "countryName",
                            "countryName"
                        )} />
                    ) : (
                        <select
                            className={`border-highlight ${visadObj.country2 ? "selected" : ""}`}
                            name="country2"
                            value={visadObj?.country2 || ""}
                            onChange={handleChange}
                        >
                            <option value="">Select Country</option>
                            {countries.map((country) => (
                                <option key={country.countryName} value={country.countryName}>
                                    {country.countryName}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                {/* Country3 Dropdown */}
                <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Country 3</label>
                    {isViewMode ? (
                        <ViewSelect value={getLabelById(
                            countries,
                            visadObj.country3,
                            "countryName",
                            "countryName"
                        )} />
                    ) : (
                        <select
                            className={`border-highlight ${visadObj.country3 ? "selected" : ""}`}
                            name="country3"
                            value={visadObj?.country3 || ""}
                            onChange={handleChange}
                        >
                            <option value="">Select Country</option>
                            {countries.map((country) => (
                                <option key={country.countryName} value={country.countryName}>
                                    {country.countryName}
                                </option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            {/* Travel Date, Applicants, Purpose */}
            <div className="flex gap-3 flex-wrap"> {/* reduced gap */}

                <div className="flex-1 max-sm:min-w-[8.5rem]">
                    <label className="label-style">Travel Date</label>
                    {isViewMode ? (
                        // <div className="w-full rounded-lg p-2 h-10 focus:outline-none focus:ring-2 bg-white border border-gray-300 ">
                        <DateViewField value={visadObj.travelDate} />
                        // </div>
                    ) : (
                        <input
                            type="date"
                            name="travelDate"
                            value={visadObj.travelDate || ""}
                            onChange={handleChange}
                            className={`border-highlight ${visadObj.travelDate ? "selected" : ""}`}
                        //  This code is for more information of highlight concept
                        //  className={`w-full rounded-lg p-2 focus:outline-none focus:ring-2 
                        //         ${visadObj.travelDates
                        //         ? "bg-blue-100 border border-blue-500"   // highlight when date is selected
                        //         : "bg-white border border-gray-300"      // default gray border
                        //     }`}
                        />
                    )}
                </div>
                {/* <div className="flex-1">
                    <label className="label-style">Travel Date</label>
                    <input
                        // className={`border-highlight`}
                        className={`w-full border rounded-lg p-2 focus:outline-none focus:ring-2 
                                ${visadObj.country1
                                ? "bg-blue-100 border border-blue-500"   // highlight for Travel Date
                                : "bg-white border border-transparent"
                            }`}

                        name="travelDates"
                        type="date"
                        onChange={handleChange}
                    />
                </div> */}

                <div className="flex-1 max-sm:min-w-[8.5rem]">
                    <label className="label-style">No. of Applicants</label>
                    {isViewMode ? (
                        <ViewField value={visadObj.noOfApplicants} />
                    ) : (
                        <input
                            className={`border-highlight`}
                            name="noOfApplicants"
                            value={Number(visadObj.noOfApplicants) || ""}
                            type="number"
                            min="1"
                            onChange={(e) => {
                                const value = e.target.value;
                                // Update as number if not empty, else empty string
                                setVisaLeadObj(prev => ({
                                    ...prev,
                                    noOfApplicants: value === "" ? "" : Number(value)
                                }));
                            }}
                        />
                    )}
                </div>

                <div className="flex-1 max-sm:min-w-[8.5rem]">
                    <label className="label-style">Purpose of Travel</label>
                    {isViewMode ? (
                        <ViewSelect
                            value={getLabelById(
                                purposeOfTravel,
                                visadObj.purposeOfTravel,
                                "id",
                                "purposeOfTravelName"
                            )}
                        />
                    ) : (
                        <select
                            className={`border-highlight`}
                            name="purposeOfTravel"
                            value={visadObj.purposeOfTravel}
                            // onChange={handleChange}
                            onChange={(e) => {
                                const value = e.target.value === "" ? null : Number(e.target.value);
                                setVisaLeadObj((prev) => ({
                                    ...prev,
                                    [e.target.name]: value,
                                }));
                            }}
                        >
                            <option value="">Select</option>
                            {/* <option value="Business">Business</option>
                            <option value="Tourism">Tourism</option>
                            <option value="Attending an Exhibition">Attending an Exhibition</option>
                            <option value="Event-Conference">Event-Conference</option>
                            <option value="Visiting Friends and Relatives">Visiting Friends and Relatives</option>
                            <option value="Transit">Transit</option> */}
                            {purposeOfTravel.map((purOfTravel) => (
                                <option key={purOfTravel.id} value={purOfTravel.id}>
                                    {purOfTravel.purposeOfTravelName}
                                </option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            {/* Visa Type & Entries */}
            <div className="flex gap-3 flex-wrap"> {/* reduced gap */}
                <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Visa Type</label>
                    {isViewMode ? (
                        <ViewSelect value={getLabelById(
                            visaType,
                            visadObj.visaType,
                            "id",
                            "visaTypeName"
                        )} />
                    ) : (
                        <select
                            className={`border-highlight`}
                            name="visaType"
                            value={visadObj.visaType}
                            // onChange={handleChange}
                            onChange={(e) => {
                                const value = e.target.value === "" ? null : Number(e.target.value);
                                setVisaLeadObj((prev) => ({
                                    ...prev,
                                    [e.target.name]: value,
                                }));
                            }}
                        >
                            <option value="">Select</option>
                            {/* <option value="Business">Business</option>
                            <option value="Tourist">Tourist</option>
                            <option value="Transit">Transit</option>
                            <option value="Dependent">Dependent</option>
                            <option value="Student">Student</option> */}
                            {visaType.map((visaTypeList) => (
                                <option key={visaTypeList.id} value={visaTypeList.id}>
                                    {visaTypeList.visaTypeName}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="flex-1 max-sm:min-w-[8.5rem]">
                    <label className="label-style">No Of Entries</label>
                    {isViewMode ? (
                        // <ViewSelect value={visadObj.noOfEntries || "-"} />
                        <ViewSelect value={getLabelById(
                            noOfEntries,
                            visadObj.noOfEntries,
                            "id",
                            "noOfEntriesName"
                        )} />
                    ) : (
                        <select
                            className={`border-highlight`}
                            name="noOfEntries"
                            value={visadObj.noOfEntries}
                            onChange={(e) => {
                                const value = e.target.value === "" ? null : Number(e.target.value);
                                setVisaLeadObj((prev) => ({
                                    ...prev,
                                    [e.target.name]: value,
                                }));
                            }}
                        >
                            <option value="">Select</option>
                            {/* <option value="Single">Single</option>
                            <option value="Double">Double</option>
                            <option value="Multiple">Multiple</option> */}
                            {noOfEntries.map((noOfEntriesList) => (
                                <option key={noOfEntriesList.id} value={noOfEntriesList.id}>
                                    {noOfEntriesList.noOfEntriesName}
                                </option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            {/* Travel Plan Status & Hotel */}
            {/* <div className="flex gap-3 flex-wrap">  */} {/* reduced gap */}
            <div className="flex gap-3 flex-wrap">
                <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Travel Plan Status</label>
                    <div className="border border-gray-300 rounded-lg px-1 py-2 flex justify-between">
                        {["Confirmed", "Tentative"].map((status1) => (
                            <label
                                key={status1}
                                className={`option-highlight
                                ${getRadioValue({
                                    selectedValue: visadObj.travelPlanStatus,
                                    optionValue: status1,
                                    isViewMode,
                                })}`}

                            // ${visadObj.travelPlanStatus === status1
                            //         ? "option-highlight-active"
                            //         : "option-highlight-inactive"
                            //     }`}
                            >
                                <input
                                    type="radio"
                                    name="travelPlanStatus"
                                    value={status1}
                                    checked={visadObj.travelPlanStatus === status1}
                                    onChange={handleChange}
                                    disabled={isViewMode}
                                />
                                {status1}
                            </label>
                        ))}
                    </div>
                </div>

                {/* <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Travel Plan Status</label>
                    <div className="border border-gray-300 rounded-lg p-2 flex justify-between">
                        {["Confirmed", "Tentative"].map((status) => (
                            <label key={status} className="flex items-center gap-2 flex-1 cursor-pointer">
                                <input type="radio" name="travelplanstatus" value={status} onChange={handleChange} />
                                {status}
                            </label>
                        ))}
                    </div>
                </div> */}

                {/* Hotel */}
                <div className="flex-1 min-w-[250px]">
                    <label className="label-style">Hotel</label>
                    <div className="border border-gray-300 rounded-lg p-2 flex justify-between">
                        {["Booked", "Not Booked", "Girikand to Book"].map((status) => (
                            <label key={status}
                                className={`option-highlight
                                        ${getRadioValue({
                                    selectedValue: visadObj.hotelBooking,
                                    optionValue: status,
                                    isViewMode,
                                })}`}

                            //     ${visadObj.hotelBooking === status
                            //     ? "option-highlight-active"
                            //     : "option-highlight-inactive"
                            // }`}
                            >
                                <input
                                    type="radio"
                                    name="hotelBooking"
                                    value={status}
                                    checked={visadObj.hotelBooking === status}
                                    onChange={handleChange}
                                    disabled={isViewMode}
                                />
                                {status}
                            </label>
                        ))}
                    </div>
                </div>
            </div>

            {/* Overseas Insurance & Passport Validity date  */}

            < PassportDetails
                passportDetailsObj={passportDetailsObj}
                setPassportDetailsObj={setPassportDetails}
                setParentObject={setVisaLeadObj}
                showInsurance={true}
                showPassportValidity={false}
                showVisaStatus={false}
                showPassportValidityDate={true}
                isViewMode={isViewMode}
            />

            {/*Passport Validity staus & passport pages */}
            <div className="flex gap-3 flex-wrap"> {/* reduced gap */}

                <div className="flex-1 min-w-[200px] flex flex-col">
                    < PassportDetails
                        passportDetailsObj={passportDetailsObj}
                        setPassportDetailsObj={setPassportDetails}
                        setParentObject={setVisaLeadObj}
                        showInsurance={false}
                        showPassportValidity={true}
                        showVisaStatus={false}
                        showPassportValidityDate={false}
                        isViewMode={isViewMode}
                    />
                </div>

                <div className="flex-1 min-w-[200px]">
                    <label className="label-style">Sufficient Passport Pages</label>
                    <div className="border border-gray-300 rounded-lg p-2 flex justify-between">
                        {["Yes", "No", "Not Sure"].map((passPages) => (
                            <label key={passPages}
                                className={`option-highlight
                                ${getRadioValue({
                                    selectedValue: visadObj.passportPages,
                                    optionValue: passPages,
                                    isViewMode,
                                })}`}

                            //                 ${
                            //     visadObj.passportPages === passPages
                            //         ? "option-highlight-active"
                            //         : "option-highlight-inactive"
                            // }`}
                            >
                                <input
                                    type="radio"
                                    name="passportPages"
                                    value={passPages}
                                    checked={visadObj.passportPages === passPages}
                                    onChange={handleChange}
                                    disabled={isViewMode} />
                                {passPages}
                            </label>
                        ))}
                    </div>
                </div>
            </div>


            {/* Passport Duration */}

            <div className="flex gap-3 flex-wrap">
                <div className="flex-1">
                    {/*  This feild is Updated on 20-01-2026 */}
                    <label className="label-style">Passport Duration</label>
                    <div className="border border-gray-300 rounded-lg p-2 flex flex-col gap-1">
                        {["10 Years", "Less Than 10 Years", "Not Sure"].map((passDue) => {
                            const isSelected = visadObj.passportDuration === passDue;
                            const isDanger = passDue === "Less Than 10 Years";
                            return (
                                <label
                                    key={passDue}
                                    className={`option-highlight
                            ${isSelected
                                            ? isViewMode
                                                ? "bg-gray-100 text-gray-800 border border"
                                                : isDanger
                                                    ? "bg-red-100 text-red-700 border border-red-300"
                                                    : "option-highlight-active"
                                            : "option-highlight-inactive"
                                        }
                            ${isViewMode ? "cursor-not-allowed" : "cursor-pointer"}
                            `}
                                >
                                    <input
                                        type="radio"
                                        name="passportDuration"
                                        value={passDue}
                                        checked={isSelected}
                                        onChange={handleChange}
                                        disabled={isViewMode}
                                        className={`mr-2 ${!isViewMode && isDanger
                                            ? "accent-red-500"
                                            : "accent-blue-500"
                                            }`}
                                    />
                                    {passDue}
                                </label>
                            );
                        })}
                    </div>
                </div>

                {/* Airticket */}
                <div className="flex-1">
                    <label className="label-style">Airticket</label>
                    <div className="border border-gray-300 rounded-lg p-2 grid grid-cols-2 gap-1">
                        {["Issued by Girikand", "Issued from other agency", "Issued Online", "Not Issued", "Blocked"].map(
                            (airTckIssuedBy, idx) => (
                                <label
                                    key={airTckIssuedBy}
                                    className={`option-highlight flex items-center gap-2 cursor-pointer
                                        ${getRadioValue({
                                        selectedValue: visadObj.airTicketIssuedBy,
                                        optionValue: airTckIssuedBy,
                                        isViewMode,
                                    })}`}

                                //     ${visadObj.airTicketIssuedBy === airTckIssuedBy
                                //     ? "option-highlight-active"
                                //     : "option-highlight-inactive"
                                // }`}
                                >
                                    <input
                                        type="radio"
                                        name="airTicketIssuedBy"
                                        value={airTckIssuedBy}
                                        checked={visadObj.airTicketIssuedBy === airTckIssuedBy}
                                        onChange={handleChange}
                                        className="accent-blue-500"
                                        disabled={isViewMode}
                                    />
                                    {airTckIssuedBy}
                                </label>
                            )
                        )}
                    </div>
                </div>
            </div>
            {/* Quote Given */}
            <div className="flex-1 min-w-[200px]">
                <label className="label-style">Quote Comments</label>
                {isViewMode ? (
                    <ViewSelect value={visadObj.quoteGiven || "-"} />
                ) : (
                    <input
                        type="text"
                        className={`border-highlight`}
                        name="quoteGiven"
                        value={visadObj.quoteGiven || ""}
                        placeholder="Enter quote"
                        onChange={handleChange}
                    />
                )}
            </div>
            <div className="flex-1 min-w-[200px]">
                <label className="label-style">Quote Amount</label>
                {isViewMode ? (
                    <ViewSelect value={visadObj.finalAmount || "-"} />
                ) : (
                    <QuoteCalculator
                        baseAmt={visadObj.quoteAmount || 0}
                        discountPct={visadObj.discountPercent || 0}
                        discountAmt={visadObj.discountAmount || 0}
                        finalAmt={visadObj.finalAmount || 0}
                        onBaseChange={onBaseAmountChange} // {(value) => setVisaLeadObj(prev => ({ ...prev, quoteAmount: value }))}
                        onDiscountChange={onDiscountAmountChange} //{(value) => setVisaLeadObj(prev => ({ ...prev, discountAmount: value }))}
                        onFinalChange={onFinalAmountChange} //{(value) => setVisaLeadObj(prev => ({ ...prev, finalAmount: value }))}
                        isViewMode={isViewMode}
                    />
                )}
            </div>

            {/* Remark */}
            <div className="flex-1 min-w-[200px]">
                <label className="label-style">Remark</label>
                {isViewMode ? (
                    <ViewSelect value={visadObj.notes || "-"} />
                ) : (
                    <textarea
                        className={`border-highlight`}
                        name="notes"
                        value={visadObj.notes || ""}
                        placeholder="Remark"
                        onChange={handleChange}
                    />
                )}
                {/* History hover component */}
                {memoIsUpdate && (
                    <HistoryHover histories={memoHistories} />)
                }
            </div>
        </div >
    );
};

export default React.memo(LeadVisa);
