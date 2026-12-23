// Release V8 · Phone Book "Enquiries" tab (2026-12-22): this customer's enquiries, laid out like
// Call Outreach "View travels" (shared TravelsPanel), with an Open button that opens the lead to update.
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import UpdateLeadsModal from "../../UpdateLeadsModal";
import TravelsPanel, { enquiryKey } from "../../CallOutreach/TravelsPanel";
import "../../CallOutreach/CallOutreach.css";
import { getCustomerTravelHistory, getEnquiryForUpdate } from "../../api/phoneBookApi";
import { useMessageBox } from "../../Notification";
import { MESSAGE_TYPES } from "../../Constants";


/** leadId: the open contact; onCountChange(total) lets the tab title show "Enquiries (n)". */
export default function EnquiriesTab({ leadId, isActive, onCountChange }) {
  const { showMessage } = useMessageBox();
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [openingKey, setOpeningKey] = useState("");
  const [modal, setModal] = useState({ open: false, lead: null, mode: "view" });

  // Another customer: forget the old history (loaded again only when the tab is opened)
  const [loadedFor, setLoadedFor] = useState("");
  useEffect(() => {
    setHistory(null);
    setError("");
    setLoadedFor("");
  }, [leadId]);

  // Load only while the tab is open, once per customer (and again after a lead is saved)
  useEffect(() => {
    const key = `${leadId}:${reloadKey}`;
    if (!isActive || loadedFor === key) return undefined;
    if (!leadId || !/^\d+$/.test(String(leadId))) return undefined;
    const controller = new AbortController();
    getCustomerTravelHistory(leadId, controller.signal)
      .then((result) => {
        setHistory(result);
        setLoadedFor(key);
        onCountChange?.(result?.enquiries?.length ?? 0);
      })
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message || "Unable to load enquiries.");
      });
    return () => controller.abort();
    // onCountChange is a setter from the parent; reloadKey refreshes after a lead is saved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId, reloadKey, isActive, loadedFor]);

  // The server checks Phone Book access and that the enquiry is this customer's, then loads it the
  // same way reminders do (LeadServices.GetLeadForEdit)
  const openEnquiry = useCallback(async (enquiry) => {
    const key = enquiryKey(enquiry);
    setOpeningKey(key);
    try {
      const lead = await getEnquiryForUpdate(leadId, enquiry.categoryId, enquiry.enquiryId);
      if (!lead) {
        showMessage("This lead could not be found.", MESSAGE_TYPES.WARNING);
        return;
      }
      // Open leads can be updated; confirmed, lost and postponed ones open read-only (as in reminders)
      setModal({ open: true, lead, mode: Number(lead.categoryStatus) === 1 ? "edit" : "view" });
    } catch (openError) {
      showMessage(openError?.message || "Unable to open this lead.", MESSAGE_TYPES.ERROR);
    } finally {
      setOpeningKey("");
    }
  }, [leadId, showMessage]);

  const closeModal = () => {
    setModal({ open: false, lead: null, mode: "view" });
    setReloadKey((value) => value + 1); // statuses may have changed
  };

  if (!isActive && !modal.open) return null;

  return (
    <div className="call-outreach phonebook-enquiries">
      <TravelsPanel
        history={history}
        error={error}
        showPostponed
        showVerticals
        onOpenEnquiry={openEnquiry}
        openingKey={openingKey}
      />
      {/* Outside the Phone Book form (a form inside a form would submit the wrong one) */}
      {modal.open && createPortal(
        <UpdateLeadsModal
          parent="Phone Book enquiries"
          isOpen={modal.open}
          onClose={closeModal}
          onSaveSuccess={closeModal}
          lead={modal.lead}
          mode={modal.mode}
          viewAllLeads={false}
        />,
        document.body,
      )}
    </div>
  );
}
