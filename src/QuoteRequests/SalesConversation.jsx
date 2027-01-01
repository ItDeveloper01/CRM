// Release V9 · Quote requests (2026-12-28): one quote on My quote requests: the conversation, the lead and a revised request.
import { useCallback, useEffect, useState } from "react";
import { FilePenLine, RefreshCcwDot } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { useGetSessionUser } from "../SessionContext";
import { getLeadQuoteRequests } from "../api/quoteRequestApi";
import { salesQuoteRoute } from "../Notifications/notificationStore";
import useOpenQuote from "../Notifications/useOpenQuote";
import { QuotePanel } from "./QuoteColumns";
import { SalesComposer, SalesMessages } from "./SalesThread";
import LeadWindow, { isOpenLead, loadHolidayLead } from "./LeadWindow";
import { QUOTE_STATUS, formatDate } from "./quoteRequestRules";

const button = "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60";

/** onChanged: something was sent, so the list must follow */
export default function SalesConversation({ holidayLeadId, onChanged, onBack }) {
  const { user } = useGetSessionUser();
  const token = user?.token;
  const { showMessage } = useMessageBox();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [shownLead, setShownLead] = useState(null); // { lead, withQuote }
  const [isOpening, setIsOpening] = useState(false);
  const newsKey = useOpenQuote("sales", holidayLeadId, token);

  useEffect(() => {
    const controller = new AbortController();
    getLeadQuoteRequests(holidayLeadId, token, controller.signal)
      .then((result) => { setData(result); setError(""); })
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [holidayLeadId, token, reloadKey, newsKey]);

  const changed = useCallback(() => { setReloadKey((key) => key + 1); onChanged(); }, [onChanged]);

  const openLead = async (withQuote) => {
    setIsOpening(true);
    try {
      const lead = await loadHolidayLead(holidayLeadId, user);
      if (withQuote && !isOpenLead(lead)) {
        showMessage("This lead is closed, so a revised quote cannot be requested. You can still send a message.", MESSAGE_TYPES.WARNING);
      } else {
        setShownLead({ lead, withQuote });
      }
    } catch (e) {
      showMessage(e.response ? "The lead could not be opened." : e.message, MESSAGE_TYPES.ERROR);
    } finally {
      setIsOpening(false);
    }
  };

  // Something already shown stays when a reload fails: the user may be writing
  if (!data) return error
    ? <p role="alert" className="p-4 text-sm text-red-600">{error}</p>
    : <p className="p-4 text-sm text-gray-500">Loading the conversation...</p>;

  return (
    <>
      <QuotePanel
        title={data.ftNumber || "No number"}
        subtitle={[data.guestName, data.tripType && `FIT ${data.tripType}`].filter(Boolean).join(", ")}
        status={QUOTE_STATUS[data.status]}
        facts={[
          ["Destination", data.destination || "Not given"],
          ["Travel date", data.travelDate ? formatDate(data.travelDate) : "Not given"],
          ["With", data.assignedToName || "Not assigned yet"],
        ]}
        headerActions={<button type="button" disabled={isOpening} onClick={() => openLead(false)} className={button}><FilePenLine size={15} aria-hidden="true" /> Open lead</button>}
        onBack={onBack}
        footer={data.canMessage && (
          <SalesComposer holidayLeadId={holidayLeadId} token={token} onChanged={changed}>
            <button type="button" disabled={isOpening} onClick={() => openLead(true)} className={button}><RefreshCcwDot size={15} aria-hidden="true" /> Request revised quote</button>
          </SalesComposer>
        )}
      >
        {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
        <SalesMessages data={data} token={token} onChanged={changed} />
      </QuotePanel>
      {shownLead && (
        <LeadWindow lead={shownLead.lead} withQuote={shownLead.withQuote} returnTo={salesQuoteRoute(holidayLeadId)} onClose={() => setShownLead(null)} onSaved={changed} />
      )}
    </>
  );
}
