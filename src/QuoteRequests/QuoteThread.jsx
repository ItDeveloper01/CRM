// Release V9 · Quote requests (2026-12-28): the conversation of one quote, oldest first, for Sales and Operations.
// The quotation files are listed at the top; older messages are folded.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import DOMPurify from "dompurify";
import QuoteFiles from "./QuoteFiles";
import { formatDateTime, messageTitle, textPreview } from "./quoteRequestRules";

const OPEN_MESSAGES = 2; // the latest ones
const ALLOWED = { ALLOWED_TAGS: ["p", "br", "b", "strong", "i", "em", "u", "ul", "ol", "li"], ALLOWED_ATTR: [] };
const isFromOperations = (m) => ["Quotation", "Question", "Reply"].includes(m.messageType);

function MessageText({ text }) {
  if (!text) return null;
  if (!/^<(p|ul|ol)>/.test(text)) return <p className="whitespace-pre-wrap break-words text-gray-800">{text}</p>; // from before the rich text box
  return (
    <div
      className="space-y-1 break-words text-gray-800 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(text, ALLOWED) }}
    />
  );
}

/**
 * messages: oldest first. download: (file, token) => Promise
 * badges(m): small labels next to the title. actions(m): buttons on the right. footer(m): under the text.
 */
export default function QuoteThread({ messages, token, download, badges, actions, footer }) {
  const [openIds, setOpenIds] = useState(() => new Set(messages.slice(-OPEN_MESSAGES).map((m) => m.id)));
  const shownIds = useRef(new Set(messages.map((m) => m.id)));
  const endRef = useRef(null);
  const lastId = messages.at(-1)?.id;

  // New messages open by themselves; what the user opened or closed stays that way
  useEffect(() => {
    const fresh = messages.slice(-OPEN_MESSAGES).filter((m) => !shownIds.current.has(m.id)).map((m) => m.id);
    messages.forEach((m) => shownIds.current.add(m.id));
    if (fresh.length) setOpenIds((ids) => new Set([...ids, ...fresh]));
  }, [messages]);

  // Only the conversation itself scrolls to its end, not the page around it
  useEffect(() => {
    const box = endRef.current?.closest("[data-quote-scroll]");
    if (box) box.scrollTop = box.scrollHeight;
  }, [lastId]);

  const quotations = useMemo(() => messages.filter((m) => m.messageType === "Quotation" && m.files?.length).reverse(), [messages]);
  const toggle = (id) => setOpenIds((ids) => { const next = new Set(ids); if (!next.delete(id)) next.add(id); return next; });

  return (
    <div className="space-y-3 text-sm">
      {quotations.length > 0 && (
        <section aria-label="Quotation files" className="rounded-lg border border-green-200 bg-green-50 px-3 py-2">
          <h4 className="font-medium text-green-900">Quotation files</h4>
          {quotations.map((m, i) => (
            <div key={m.id} className="mt-1 flex flex-wrap items-center gap-x-3">
              <span className="text-xs text-gray-700">{formatDateTime(m.sentOn)}{i === 0 && quotations.length > 1 ? " (latest)" : ""}</span>
              <QuoteFiles files={m.files} token={token} download={download} />
            </div>
          ))}
        </section>
      )}
      <ul aria-label="Conversation" className="space-y-2">
        {messages.map((m) => {
          const isOpen = openIds.has(m.id);
          const Chevron = isOpen ? ChevronDown : ChevronRight;
          return (
            <li key={m.id} className={`rounded-lg border px-3 py-2 ${isFromOperations(m) ? "border-blue-200 bg-blue-50/50 sm:ml-8" : "border-gray-200 bg-white sm:mr-8"}`}>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(m.id)} className="flex min-w-0 flex-1 items-start gap-1 text-left">
                  <Chevron size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-gray-500" />
                  <span className="min-w-0">
                    <span className="font-medium text-gray-900">{m.sentByName}</span>
                    <span className="text-gray-600"> · {messageTitle(m)} · {formatDateTime(m.sentOn)}</span>
                    {!isOpen && <span className="block truncate text-gray-600">{textPreview(m.text || m.changeNote) || (m.files?.length ? `${m.files.length} file(s)` : "")}</span>}
                  </span>
                </button>
                <span className="flex flex-wrap items-center gap-2">{badges?.(m)}{isOpen && actions?.(m)}</span>
              </div>
              {isOpen && (
                <div className="space-y-2 pl-5 pt-1">
                  {m.changeNote && <p className="break-words text-gray-800">What changed: {m.changeNote}</p>}
                  <MessageText text={m.text} />
                  <QuoteFiles files={m.files} token={token} download={download} />
                  {footer?.(m)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <span ref={endRef} />
    </div>
  );
}
