// Release V9 · Quote requests (2026-12-28): the list on the left, the conversation on the right.
// On a phone or tablet the list is shown first, and the conversation takes its place.
import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { formatDateTime } from "./quoteRequestRules";

const HEIGHT = "lg:h-[calc(100vh-11rem)] lg:min-h-[28rem]";
const DASHBOARD_HEIGHT = "lg:h-[calc(100vh-15rem)] lg:min-h-[28rem]"; // the dashboard header takes more room

/** list: shown on the left. children: the open conversation, or nothing. */
export function QuoteColumns({ list, isOnDashboard = false, children }) {
  return (
    <div className={`gap-3 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] ${isOnDashboard ? DASHBOARD_HEIGHT : HEIGHT}`}>
      <div className={`min-h-0 flex-col rounded-lg border border-slate-200 bg-white lg:flex ${children ? "hidden" : "flex"}`}>{list}</div>
      <div className={`min-h-0 flex-col rounded-lg border border-slate-200 bg-white lg:flex ${children ? "flex" : "hidden"}`}>
        {children || <p className="m-auto p-6 text-center text-sm text-gray-600">Choose a request on the left to see the conversation.</p>}
      </div>
    </div>
  );
}

/** rows: [{ id, ftNumber, guestName, detail, on, status: { label, className } }] */
export function QuoteList({ rows, openId, unreadIds, onOpen }) {
  return (
    <ul className="min-h-0 flex-1 divide-y divide-gray-200 overflow-y-auto text-sm">
      {rows.map((q) => {
        const isUnread = unreadIds.has(q.id);
        return (
          <li key={q.id}>
            <button type="button" aria-current={openId === q.id} onClick={() => onOpen(q.id)} className={`block w-full border-l-4 px-3 py-2 text-left ${openId === q.id ? "border-l-blue-600 bg-blue-50" : "border-l-transparent hover:bg-gray-50"}`}>
              <span className="flex items-center justify-between gap-2">
                <span className={`truncate text-gray-900 ${isUnread ? "font-bold" : "font-medium"}`}>{q.ftNumber || "No number"}</span>
                {isUnread && <span className="shrink-0 rounded-full bg-blue-600 px-2 text-xs font-medium text-white">Unread</span>}
              </span>
              <span className="block truncate text-gray-800">{q.guestName}</span>
              {q.detail && <span className="block truncate text-xs text-gray-600">{q.detail}</span>}
              <span className="mt-1 flex items-center justify-between gap-2">
                <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${q.status?.className || ""}`}>{q.status?.label}</span>
                <span className="whitespace-nowrap text-xs text-gray-500">{formatDateTime(q.on)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function QuotePager({ page, pages, isLoading, onPage }) {
  if (pages <= 1) return null;
  const button = "rounded-lg border border-gray-300 px-2 py-1 hover:bg-gray-50 disabled:opacity-50";
  return (
    <div className="flex items-center justify-between gap-2 border-t border-gray-200 p-2 text-sm">
      <button type="button" className={button} disabled={isLoading || page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className={button} disabled={isLoading || page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

/** The right side: title and facts stay, the conversation scrolls, writing is at the bottom. facts: [[name, value]] */
export function QuotePanel({ title, subtitle, status, facts, headerActions, onBack, footer, children }) {
  // The buttons to reply come into view when a conversation is opened and when the text box opens under them
  const footerRef = useRef(null);
  const hasFooter = Boolean(footer);
  useEffect(() => {
    if (!footerRef.current || !window.ResizeObserver) return undefined;
    const observer = new ResizeObserver(() => footerRef.current?.scrollIntoView({ block: "nearest" }));
    observer.observe(footerRef.current);
    return () => observer.disconnect();
  }, [hasFooter]);

  return (
    <section aria-label={`Conversation ${title}`} className="flex min-h-0 flex-1 flex-col">
      <header className="space-y-2 border-b border-gray-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {onBack && <button type="button" aria-label="Back to the list" onClick={onBack} className="rounded-full p-1.5 hover:bg-gray-100 lg:hidden"><ArrowLeft size={18} /></button>}
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
                {title}
                {status && <span className={`rounded px-2 py-0.5 text-xs font-medium ${status.className}`}>{status.label}</span>}
              </h3>
              <p className="truncate text-sm text-gray-600">{subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">{headerActions}</div>
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {facts.map(([name, value]) => <div key={name} className="flex gap-1"><dt className="text-gray-500">{name}:</dt><dd className="text-gray-900">{value}</dd></div>)}
        </dl>
      </header>
      <div data-quote-scroll className="min-h-0 flex-1 overflow-y-auto bg-gray-50 p-3">{children}</div>
      {footer && <footer ref={footerRef} className="max-h-[60%] overflow-y-auto border-t border-gray-200 p-3">{footer}</footer>}
    </section>
  );
}
