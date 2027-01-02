// Release V9 · Operations quote requests (2026-12-28): one request: the trip, the conversation with Sales, writing,
// and for who may do so: giving it to somebody else and approving a quotation. What is shown follows the permissions.
import { useCallback, useEffect, useState } from "react";
import { FileText, RotateCcw } from "lucide-react";
import { assignQuote, downloadOperationsQuoteFile, getRequestCopy, openQuote, resendQuoteReply, reviewQuotation, sendQuoteReply } from "../api/operationsQuoteApi";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import useOpenQuote from "../Notifications/useOpenQuote";
import { QuotePanel } from "../QuoteRequests/QuoteColumns";
import QuoteComposer from "../QuoteRequests/QuoteComposer";
import QuoteEmailDialog from "../QuoteRequests/QuoteEmailDialog";
import QuoteThread from "../QuoteRequests/QuoteThread";
import { formatDate, formatDateTime } from "../QuoteRequests/quoteRequestRules";
import { OPERATIONS_STATUS } from "./operationsQuoteRules";

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const linkButton = "inline-flex items-center gap-1 whitespace-nowrap font-medium text-blue-700 hover:underline disabled:text-gray-400";

const travellers = ({ adults, children, infants }) =>
  adults == null ? "Not given" : [
    plural(adults, "adult", "adults"),
    children > 0 && plural(children, "child", "children"),
    infants > 0 && plural(infants, "infant", "infants"),
  ].filter(Boolean).join(", ");

const assignmentText = ({ fromName, toName, byName, teamName }) => {
  if (!toName && teamName) return `${fromName ? `Moved from ${fromName} to` : "Given to"} the team of ${teamName}${byName ? ` by ${byName}` : " automatically"}`;
  if (!toName) return `Taken back${fromName ? ` from ${fromName}` : ""} by ${byName}`;
  return `${fromName ? `Moved from ${fromName} to` : "Given to"} ${toName}${byName ? ` by ${byName}` : " automatically"}`;
};

const MAX_RETURN_NOTE = 500;
const APPROVAL = {
  Pending: { label: "Waiting for approval", className: "bg-purple-50 text-purple-700" },
  Approved: { label: "Approved", className: "bg-green-50 text-green-700" },
  Returned: { label: "Returned", className: "bg-red-50 text-red-700" },
};

function ReviewButtons({ messageId, token, run, isBusy }) {
  const [note, setNote] = useState(null); // null: not returning it
  if (note === null) {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={isBusy} onClick={() => run(() => reviewQuotation(messageId, true, "", token))} className="rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60">Approve and send to sales</button>
        <button type="button" disabled={isBusy} onClick={() => setNote("")} className="rounded-lg border border-gray-300 bg-white px-3 py-2 font-medium hover:bg-gray-50">Return for correction</button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <label className="block">What must be corrected?
        <textarea rows={2} autoFocus maxLength={MAX_RETURN_NOTE} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 p-2" />
      </label>
      <div className="flex gap-2">
        <button type="button" disabled={isBusy || !note.trim()} onClick={() => run(() => reviewQuotation(messageId, false, note.trim(), token))} className="rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60">Return it</button>
        <button type="button" disabled={isBusy} onClick={() => setNote(null)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 hover:bg-gray-50">Cancel</button>
      </div>
    </div>
  );
}

// In the list "Given to" a team is told from a person by this
const TEAM = "team:";
const toAssignment = (value) => (value.startsWith(TEAM) ? { teamManagerId: value.slice(TEAM.length) } : { userId: value });

/** Those who see all teams choose a team or a person in it; a manager only from the own team. */
function GivenTo({ quote, isBusy, onChange }) {
  const { teams, canBeGivenTo } = quote;
  const option = (p) => <option key={p.userId} value={p.userId}>{p.name}</option>;
  const inNoTeam = canBeGivenTo.filter((p) => !teams.some((t) => t.userId === p.teamId));
  return (
    <label className="inline-flex items-center gap-2 text-gray-600">Given to
      <select aria-label="Given to" value={quote.assignedTo || (teams.some((t) => t.userId === quote.teamId) ? TEAM + quote.teamId : "")} disabled={isBusy} onChange={(e) => onChange(toAssignment(e.target.value))} className="max-w-[14rem] rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-gray-900">
        <option value="">Unassigned</option>
        {quote.assignedTo && !canBeGivenTo.some((p) => p.userId === quote.assignedTo) && <option value={quote.assignedTo}>{quote.assignedToName}</option>}
        {teams.map((t) => (
          <optgroup key={t.userId} label={`Team of ${t.name}`}>
            <option value={TEAM + t.userId}>Next in the team of {t.name}</option>
            {canBeGivenTo.filter((p) => p.teamId === t.userId).map(option)}
          </optgroup>
        ))}
        {teams.length > 0 && inNoTeam.length > 0 ? <optgroup label="Others">{inNoTeam.map(option)}</optgroup> : inNoTeam.map(option)}
      </select>
    </label>
  );
}

/** onOpened(id, status): the request as it is now. onChanged: something was sent or moved, so the list must follow. */
export default function OperationsConversation({ id, token, onOpened, onChanged, onBack }) {
  const { showMessage } = useMessageBox();
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState("");
  const [copyId, setCopyId] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const newsKey = useOpenQuote("operations", id, token);
  const changed = useCallback(() => { setReloadKey((key) => key + 1); onChanged?.(); }, [onChanged]);

  useEffect(() => {
    let isCurrent = true;
    openQuote(id, token)
      .then((data) => { if (isCurrent) { setQuote(data); setError(""); onOpened?.(id, data.status); } })
      .catch((e) => { if (isCurrent) setError(e.message); });
    return () => { isCurrent = false; };
  }, [id, token, onOpened, reloadKey, newsKey]);

  const run = async (action) => {
    setIsBusy(true);
    try {
      const result = await action();
      showMessage(result.message, result.sent === false ? MESSAGE_TYPES.WARNING : MESSAGE_TYPES.INFO);
    } catch (e) {
      showMessage(e.message, MESSAGE_TYPES.ERROR);
    } finally {
      setIsBusy(false);
      changed();
    }
  };

  // Something already shown stays when a reload fails: the user may be writing
  if (!quote) return error
    ? <p role="alert" className="p-4 text-sm text-red-600">{error}</p>
    : <p className="p-4 text-sm text-gray-500">Opening the request...</p>;

  const isWaiting = quote.status === "PendingApproval";
  const canAssign = quote.canBeGivenTo.length > 0;
  const modes = [
    { key: "Message", label: "Message", sendLabel: "Send message", placeholder: "Write to the salesperson", asksAnswer: !isWaiting },
    !isWaiting && { key: "Quotation", label: "Quotation", sendLabel: quote.needsApproval ? "Send for approval" : "Send quotation", placeholder: "Write to the salesperson and attach the quotation", needsFile: true },
  ].filter(Boolean);
  const send = ({ mode, html, files, needsAnswer }) =>
    sendQuoteReply(id, mode === "Quotation" ? "Quotation" : needsAnswer ? "Question" : "Reply", html, files, token);

  const facts = [
    ["Destination", quote.destination || "Not given"],
    ["Travel date", quote.travelDate ? `${formatDate(quote.travelDate)}${quote.flexibleDays > 0 ? ` (± ${plural(quote.flexibleDays, "day", "days")})` : ""}` : "Not given"],
    ["Travellers", travellers(quote)],
    ["Rooms", quote.rooms ?? "Not given"],
  ];

  return (
    <>
      <QuotePanel
        title={quote.ftNumber || "No number"}
        subtitle={`${quote.guestName}, FIT ${quote.tripType}`}
        status={OPERATIONS_STATUS[quote.status]}
        facts={facts}
        onBack={onBack}
        headerActions={canAssign && <GivenTo quote={quote} isBusy={isBusy} onChange={(to) => run(() => assignQuote(id, to, token))} />}
        footer={quote.canReply && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-700">Reply to sales</p>
            {isWaiting && !quote.canReview && <p className="rounded-lg bg-purple-50 px-3 py-2 text-sm text-purple-800">The quotation is waiting for approval. Sales does not see it yet.</p>}
            <QuoteComposer modes={modes} onSend={send} onSent={changed} />
          </div>
        )}
      >
        {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
        <QuoteThread
          // What changed is plain text; the text of other messages is from the rich text box
          messages={quote.messages.map((m) => (m.messageType === "Request" ? { ...m, changeNote: m.text, text: null } : m))}
          token={token}
          download={downloadOperationsQuoteFile}
          badges={(m) => (
            <>
              {m.approvalStatus && <span className={`rounded px-2 py-0.5 text-xs font-medium ${APPROVAL[m.approvalStatus]?.className}`}>{APPROVAL[m.approvalStatus]?.label}{m.reviewedByName ? ` by ${m.reviewedByName}` : ""}</span>}
              {m.canResend && <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Email failed</span>}
            </>
          )}
          actions={(m) => (
            <>
              {m.messageType === "Request" && <button type="button" onClick={() => setCopyId(m.id)} className={linkButton}><FileText size={15} aria-hidden="true" /> View full request</button>}
              {m.canResend && <button type="button" disabled={isBusy} onClick={() => run(() => resendQuoteReply(m.id, token))} className={linkButton}><RotateCcw size={15} aria-hidden="true" /> Resend email</button>}
            </>
          )}
          footer={(m) => (
            <>
              {m.reviewNote && <p className="break-words text-red-700">{m.approvalStatus === "Returned" ? "To correct: " : "Note: "}{m.reviewNote}</p>}
              {quote.canReview && m.approvalStatus === "Pending" && <ReviewButtons messageId={m.id} token={token} run={run} isBusy={isBusy} />}
            </>
          )}
        />
        {quote.assignments.length > 0 && (
          <details className="mt-3 text-sm text-gray-600">
            <summary className="cursor-pointer">Assignment history ({quote.assignments.length})</summary>
            <ul className="mt-1 list-disc pl-5">
              {quote.assignments.map((a, i) => <li key={i}>{assignmentText(a)}, {formatDateTime(a.on)}</li>)}
            </ul>
          </details>
        )}
      </QuotePanel>
      {copyId && <QuoteEmailDialog messageId={copyId} token={token} loadEmail={getRequestCopy} onClose={() => setCopyId(null)} />}
    </>
  );
}
