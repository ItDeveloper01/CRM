import React, { useEffect } from "react";
import { X } from "lucide-react";
import Leadgeneration from "./LeadsGeneration"; // your existing form component

export default function UpdateLeadsModal({parent, isOpen, onClose, onSaveSuccess,  lead, mode ,viewAllLeads, isGenerateNewLeadAllowed, startWithQuoteRequest, returnTo}) { // the last two: Release V9 · Quote requests
 
  //alert(`Modal opened from: ${parent} \n viewAllLeads value is : ${viewAllLeads} \n isGenerateNewLeadAllowed value is : ${isGenerateNewLeadAllowed}`);
  useEffect(() => {
    // Prevent background scrolling when modal is open
    console.log("Parent component:", parent);
    console.log("Modal received:", viewAllLeads);

    

  }, []);
 if (!isOpen || !lead) return null;
  // if (!isOpen || (mode !== "create" && !lead)) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40">
      <div className="bg-white w-11/12 md:w-5/6 lg:w-3/4 xl:w-2/3 rounded-2xl shadow-lg relative max-h-[90vh] flex flex-col">
        {/* Header */}
        {/* <div className="flex justify-between items-center border-b px-4 py-2 flex-shrink-0"> */}
        <div className="flex items-center border-b px-4 py-2 flex-shrink-0 relative">
          {/* <h2 className="font-semibold"> */}
           <h2 className="absolute left-1/2 -translate-x-1/2 text-2xl font-bold text-blue-600">
            {mode === "view"
              ? "View Lead Form"
              : mode === "edit"
              ? "Update Lead Form"
              : "Lead Generation Form"}
          </h2>
          <button
            onClick={onClose}
            className=" ml-auto p-2 hover:bg-gray-100 rounded-full"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body (Lead Generation Form) */}
        {/* <div className="p-4 overflow-y-auto flex-1 max-h-[calc(90vh-60px)]"> */}
        <div className="flex-1 w-full h-full p-4 overflow-y-auto">
          <Leadgeneration lead={lead}  onClose={onClose} onSaveSuccess={onSaveSuccess}  mode={mode} viewAllLeads={viewAllLeads} isGenerateNewLeadAllowed={isGenerateNewLeadAllowed} 
           fullWidth={true} startWithQuoteRequest={startWithQuoteRequest} returnTo={returnTo}
          />
        </div>
      </div>
    </div>
  );
}
