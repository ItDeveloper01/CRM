// Release V9 · Quote requests (2026-12-28): the conversation as Sales sees it, on the lead form and on My quote requests.
import { useState } from "react";
import { Eye, RotateCcw } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { downloadSalesQuoteFile, resendQuoteEmail, resendSalesMessage, sendSalesMessage } from "../api/quoteRequestApi";
import QuoteComposer from "./QuoteComposer";
import QuoteEmailDialog from "./QuoteEmailDialog";
import QuoteThread from "./QuoteThread";
import { QUOTE_STATUS } from "./quoteRequestRules";

const linkButton = "inline-flex items-center gap-1 whitespace-nowrap text-blue-700 hover:underline disabled:text-gray-400 disabled:no-underline";
const MESSAGE_MODES = [{ key: "Message", label: "Message", sendLabel: "Send message", placeholder: "Write to Operations" }];
const isRequest = (m) => m.messageType === "Request";
const isFromSales = (m) => isRequest(m) || m.messageType === "Answer";

/** data: from getLeadQuoteRequests, newest first */
export function SalesMessages({ data, token, onChanged }) {
  const { showMessage } = useMessageBox();
  const [emailId, setEmailId] = useState(null);
  const [resendingId, setResendingId] = useState(null);

  const resend = async (message) => {
    setResendingId(message.id);
    try {
      const result = await (isRequest(message) ? resendQuoteEmail : resendSalesMessage)(message.id, token);
      showMessage(result.message, result.sent ? MESSAGE_TYPES.INFO : MESSAGE_TYPES.ERROR);
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
    } finally {
      setResendingId(null);
      onChanged();
    }
  };

  return (
    <>
      <QuoteThread
        messages={[...data.messages].reverse()}
        token={token}
        download={downloadSalesQuoteFile}
        // Whether Operations' own email arrived does not matter here: the message is shown
        badges={(m) => isFromSales(m) && m.deliveryStatus !== "Sent" && (
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${QUOTE_STATUS[m.deliveryStatus]?.className || ""}`}>{QUOTE_STATUS[m.deliveryStatus]?.label || m.deliveryStatus}</span>
        )}
        actions={(m) => (
          <>
            {data.canViewEmails && isRequest(m) && <button type="button" className={linkButton} onClick={() => setEmailId(m.id)}><Eye size={15} aria-hidden="true" /> View email</button>}
            {m.canResend && <button type="button" className={linkButton} disabled={resendingId !== null} onClick={() => resend(m)}><RotateCcw size={15} aria-hidden="true" /> {resendingId === m.id ? "Sending..." : "Resend"}</button>}
          </>
        )}
      />
      {emailId && <QuoteEmailDialog messageId={emailId} token={token} onClose={() => setEmailId(null)} />}
    </>
  );
}

/** children: more buttons next to Message */
export function SalesComposer({ holidayLeadId, token, onChanged, children }) {
  return (
    <QuoteComposer modes={MESSAGE_MODES} onSend={({ html, files }) => sendSalesMessage(holidayLeadId, html, files, token)} onSent={onChanged}>
      {children}
    </QuoteComposer>
  );
}
