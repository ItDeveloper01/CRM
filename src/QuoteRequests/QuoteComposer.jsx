// Release V9 · Quote requests (2026-12-28): writing in a conversation, for Operations (message, quotation) and Sales.
// Closed until a button is clicked, so the conversation has the room.
import { Suspense, lazy, useId, useRef, useState } from "react";
import { FileText, MessageSquare, Paperclip, X } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { QUOTE_FILE_TYPES, fileSize, isEmptyText, quoteFilesError } from "./quoteFileRules";

const QuoteTextEditor = lazy(() => import("./QuoteTextEditor"));
const plainButton = "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60";

/**
 * modes: [{ key, label, sendLabel, placeholder, needsFile, asksAnswer }]. asksAnswer: shows the "needs an answer" tick.
 * onSend: ({ mode, html, files, needsAnswer }) => Promise<{ sent, message }>
 * onSent: after the message is saved, also when only its email failed
 * children: more buttons next to those of the modes
 */
export default function QuoteComposer({ modes, onSend, onSent, children }) {
  const labelId = useId();
  const { showMessage } = useMessageBox();
  const fileInput = useRef(null);
  const [modeKey, setModeKey] = useState("");
  const [html, setHtml] = useState("");
  const [files, setFiles] = useState([]);
  const [needsAnswer, setNeedsAnswer] = useState(false);
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const mode = modes.find((m) => m.key === modeKey);

  const addFiles = (added) => {
    const next = [...files, ...added];
    const problem = quoteFilesError(next);
    setError(problem);
    if (!problem) setFiles(next);
  };

  const close = () => {
    setModeKey("");
    setHtml("");
    setFiles([]);
    setNeedsAnswer(false);
    setError("");
  };
  const cancel = () => {
    if ((isEmptyText(html) && files.length === 0) || window.confirm("Discard this message?")) close();
  };

  const send = async () => {
    const problem = isEmptyText(html) ? "Write a message first." : mode.needsFile && files.length === 0 ? "Attach the quotation first." : "";
    setError(problem);
    if (problem) return;
    setIsSending(true);
    try {
      const result = await onSend({ mode: mode.key, html, files, needsAnswer: Boolean(mode.asksAnswer) && needsAnswer });
      close();
      showMessage(result.message, result.sent ? MESSAGE_TYPES.INFO : MESSAGE_TYPES.WARNING);
      onSent();
    } catch (e) {
      setError(e.message); // nothing was saved: the text and files stay
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {modes.map((m) => (
          <button key={m.key} type="button" aria-pressed={m.key === modeKey} disabled={isSending} onClick={() => { setModeKey(m.key); setError(""); }} className={m.key === modeKey ? `${plainButton} !border-blue-600 !bg-blue-50 !text-blue-700` : plainButton}>
            {m.needsFile ? <FileText size={15} aria-hidden="true" /> : <MessageSquare size={15} aria-hidden="true" />} {m.label}
          </button>
        ))}
        {children}
      </div>
      {mode && (
        <div role="group" aria-labelledby={labelId} className="space-y-2">
          <span id={labelId} className="sr-only">{mode.label}</span>
          <Suspense fallback={<p className="py-6 text-gray-500">Opening the text box...</p>}>
            <QuoteTextEditor onChange={(value) => { setHtml(value); setError(""); }} onFiles={addFiles} placeholder={mode.placeholder} />
          </Suspense>
          {files.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {files.map((file, i) => (
                <li key={`${file.name}-${i}`} className="inline-flex max-w-xs items-center gap-1 rounded-lg bg-gray-100 px-2 py-1">
                  <span className="truncate">{file.name}</span>
                  <span className="whitespace-nowrap text-xs text-gray-500">{fileSize(file.size)}</span>
                  <button type="button" disabled={isSending} aria-label={`Remove ${file.name}`} onClick={() => { setFiles(files.filter((_, n) => n !== i)); setError(""); }} className="rounded p-0.5 hover:bg-gray-200"><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <input ref={fileInput} type="file" multiple accept={QUOTE_FILE_TYPES} aria-label="Attach files" onChange={(e) => { addFiles([...e.target.files]); e.target.value = ""; }} className="hidden" />
              <button type="button" disabled={isSending} onClick={() => fileInput.current.click()} title="PDF, Word, Excel, JPG or PNG. Up to 10 MB each, 18 MB together." className={plainButton}><Paperclip size={15} aria-hidden="true" /> {mode.needsFile ? "Attach quotation" : "Attach file"}</button>
              {mode.asksAnswer && (
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={needsAnswer} disabled={isSending} onChange={(e) => setNeedsAnswer(e.target.checked)} className="h-4 w-4" /> Needs an answer from sales
                </label>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={isSending} onClick={cancel} className={plainButton}>Cancel</button>
              <button type="button" disabled={isSending} onClick={send} className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60">{isSending ? "Sending..." : mode.sendLabel}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
