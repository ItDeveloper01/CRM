// Release V9 · FIT quote requests (2026-12-26): the exact copy of an email sent to Operations.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { getQuoteEmail } from "../api/quoteRequestApi";
import { formatDateTime } from "./quoteRequestRules";

// loadEmail: Release V9 · Operations opens its own copy, which has no To and CC
export default function QuoteEmailDialog({ messageId, token, onClose, loadEmail = getQuoteEmail }) {
  const [email, setEmail] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadEmail(messageId, token, controller.signal)
      .then(setEmail)
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [messageId, token, loadEmail]);

  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Above the Update Lead window (z-50), which it can be opened from
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-3">
      <div role="dialog" aria-modal="true" aria-label="Quote request email" className="flex h-[90vh] w-full max-w-5xl flex-col rounded-xl bg-white shadow-lg">
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0 text-sm text-gray-600">
            <h3 className="break-words text-base font-semibold text-gray-800">{email?.subject || "Quote request email"}</h3>
            {email && (
              <>
                {email.to !== undefined && <p className="break-words">To: {email.to || "Not sent"}</p>}
                {email.cc && <p className="break-words">CC: {email.cc}</p>}
                <p>Requested by {email.sentByName} on {formatDateTime(email.sentOn)}</p>
              </>
            )}
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-gray-100"><X size={20} /></button>
        </div>
        {error && <p role="alert" className="p-4 text-sm text-red-600">{error}</p>}
        {!email && !error && <p className="p-4 text-sm text-gray-500">Loading the email...</p>}
        {/* sandbox: the email holds text typed by users, so no script in it may run */}
        {email && <iframe title="Email sent" sandbox="" srcDoc={email.htmlBody} className="w-full flex-1 rounded-b-xl" />}
      </div>
    </div>,
    document.body
  );
}
