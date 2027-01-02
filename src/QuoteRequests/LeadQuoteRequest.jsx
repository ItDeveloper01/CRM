// Release V9 · FIT quote requests (2026-12-26): the quote part of the lead form. Shows the FT number, says
// when a quote was already requested, and holds the "Request quote" tick; the email goes out when the lead is saved.
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronDown, CircleCheck, FileText, Send } from "lucide-react";
import { getLeadQuoteRequests } from "../api/quoteRequestApi";
import { SalesComposer, SalesMessages } from "./SalesThread";
import { useQuoteNews } from "../Notifications/notificationStore";
import { MAX_CHANGE_NOTE, formatDateTime } from "./quoteRequestRules";

export default function LeadQuoteRequest({
  holidayLeadId, ftNumber, tripType, token, isViewMode,
  isRequested, onRequestedChange, note, onNoteChange, noteError, onSentCountChange, isShownFirst = false, hint = "",
}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const { newsKey } = useQuoteNews("sales", holidayLeadId || 0); // Release V9 · follows a reply that just arrived
  const sectionRef = useRef(null);
  const sentCountRef = useRef(onSentCountChange);
  sentCountRef.current = onSentCountChange;

  useEffect(() => {
    if (!holidayLeadId) { // a new lead has no requests yet
      setData(null);
      sentCountRef.current?.(0);
      return undefined;
    }
    const controller = new AbortController();
    setError("");
    getLeadQuoteRequests(holidayLeadId, token, controller.signal)
      .then((result) => {
        setData(result);
        sentCountRef.current?.(result.sentCount);
      })
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [holidayLeadId, token, reloadKey, newsKey]);

  // Release V9 · opened with "Request revised quote": this part is at the end of a long form
  const isLoaded = Boolean(data);
  useEffect(() => {
    if (isShownFirst && isLoaded) sectionRef.current?.scrollIntoView?.({ block: "center" });
  }, [isShownFirst, isLoaded]);

  const sentCount = data?.sentCount || 0;
  const requests = data?.messages.filter((m) => m.messageType === "Request") || [];
  const lastSent = requests.find((m) => m.deliveryStatus === "Sent");
  const lastFailed = requests[0]?.deliveryStatus === "Failed";
  const number = data?.ftNumber || ftNumber;

  const isChecking = Boolean(holidayLeadId) && !data && !error;
  const hasMessages = data?.messages.length > 0;
  const isQuestionOpen = data?.status === "QuestionSent";

  return (
    <section ref={sectionRef} aria-label="Quote request" className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
            <FileText size={18} aria-hidden="true" />
          </span>
          <div>
            <h4 className="font-semibold leading-tight text-gray-800">Quote request</h4>
            <p className="text-xs text-gray-600">FIT {tripType}</p>
          </div>
        </div>
        {number ? (
          <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-semibold tracking-wide text-blue-800">{number}</span>
        ) : (
          <span className="text-xs text-gray-600">FT number is given when the lead is saved</span>
        )}
      </div>

      <div className="space-y-3 p-4">
        {isChecking && <p className="text-sm text-gray-600">Checking earlier requests...</p>}
        {error && <p role="alert" className="text-sm text-red-700">Earlier quote requests could not be checked: {error}</p>}

        {lastFailed && (
          <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>The last quote request email could not be sent. Open the conversation below to resend it.</span>
          </p>
        )}
        {lastSent && (
          <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">
            <CircleCheck size={17} className="mt-0.5 shrink-0 text-green-700" aria-hidden="true" />
            <div>
              <p className="font-medium">Quote already requested on {formatDateTime(lastSent.sentOn)} by {lastSent.sentByName}</p>
              <p className="text-xs">Requests sent: {sentCount}</p>
            </div>
          </div>
        )}
        {(isQuestionOpen || data?.status === "QuoteReceived") && (
          <p className={`rounded-lg border px-3 py-2 text-sm ${isQuestionOpen ? "border-purple-200 bg-purple-50 text-purple-900" : "border-green-200 bg-green-50 text-green-900"}`}>
            {isQuestionOpen ? "Operations needs an answer. Open the conversation below." : "Operations sent a quotation. Open the conversation below to see it."}
          </p>
        )}
        {isViewMode && holidayLeadId && data && !hasMessages && <p className="text-sm text-gray-600">No quote requested yet.</p>}

        {!isViewMode && (
          <div className={`rounded-lg border transition-colors ${isRequested ? "border-blue-500 bg-blue-50" : "border-gray-300 bg-white hover:border-blue-400"}`}>
            {/* relative: keeps the hidden checkbox in here; without it the whole window gets a second scrollbar */}
            <label className="relative flex cursor-pointer items-start gap-3 p-3">
              <input
                type="checkbox"
                checked={isRequested}
                onChange={(e) => onRequestedChange(e.target.checked)}
                aria-labelledby="requestQuoteTitle"
                aria-describedby="requestQuoteHint"
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 peer-focus-visible:ring-offset-2 ${isRequested ? "border-blue-600 bg-blue-600 text-white" : "border-gray-400 bg-white"}`}
              >
                {isRequested && <Check size={14} strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span id="requestQuoteTitle" className="block font-medium text-gray-800">
                  {sentCount > 0 ? "Request a revised quote" : `Request quote for FIT ${tripType}`}
                </span>
                <span id="requestQuoteHint" className="block text-xs text-gray-600">
                  {isRequested
                    ? "Operations will get the email when you save this lead. You will be in CC."
                    : "Tick to email the lead details to Operations when you save."}
                  {hint && ` ${hint}`}
                </span>
              </span>
              <Send size={18} aria-hidden="true" className={`mt-0.5 shrink-0 ${isRequested ? "text-blue-600" : "text-gray-400"}`} />
            </label>

            {isRequested && sentCount > 0 && (
              <div className="border-t border-blue-200 px-3 pb-3 pt-2">
                <label htmlFor="quoteChangeNote" className="mb-1 block text-sm font-medium text-gray-700">
                  What changed?<span className="text-red-600"> *</span>
                </label>
                <textarea
                  id="quoteChangeNote"
                  rows={2}
                  maxLength={MAX_CHANGE_NOTE}
                  value={note}
                  placeholder="For example: one more room, new travel date"
                  onChange={(e) => onNoteChange(e.target.value)}
                  aria-invalid={Boolean(noteError)}
                  aria-describedby={noteError ? "quoteChangeNoteError" : undefined}
                  className={`w-full rounded-lg border bg-white p-2 text-sm outline-none focus:ring-2 ${noteError ? "border-red-500 focus:ring-red-200" : "border-gray-300 focus:border-blue-400 focus:ring-blue-100"}`}
                />
                {noteError && <p id="quoteChangeNoteError" role="alert" className="text-sm text-red-700">{noteError}</p>}
              </div>
            )}
          </div>
        )}

        {hasMessages && (
          <div>
            <button type="button" aria-expanded={showAll} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline" onClick={() => setShowAll((shown) => !shown)}>
              {showAll ? "Hide conversation" : `View conversation (${data.messages.length})`}
              <ChevronDown size={16} aria-hidden="true" className={showAll ? "rotate-180" : ""} />
            </button>
            {showAll && (
              <div className="space-y-3 pt-2">
                <SalesMessages data={data} token={token} onChanged={reload} />
                {data.canMessage && <SalesComposer holidayLeadId={holidayLeadId} token={token} onChanged={reload} />}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
