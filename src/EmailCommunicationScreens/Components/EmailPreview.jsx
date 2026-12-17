import React, { useMemo } from "react";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Paperclip, X, AlertCircle } from "lucide-react";
import { buildPreviewDocument, formatFileSize, RECIPIENT_LABELS } from "./emailHtmlUtils";

// =====================================================================
// Shows the email as recipients will see it: subject, sender, To/CC
// (BCC only to the sender), formatted body with inline images and the
// attachment list. The body is rendered in a sandboxed iframe (no scripts).
// =====================================================================

const RecipientLine = ({ type, names }) => {
  if (!names?.length) return null;
  const shown = names.slice(0, 8).join(", ");
  const more = names.length > 8 ? ` and ${names.length - 8} more` : "";
  return (
    <div className="flex gap-2 text-sm">
      <span className="w-12 shrink-0 text-gray-500">{RECIPIENT_LABELS[type]}:</span>
      <span className="text-gray-800">
        {shown}
        {more}
      </span>
    </div>
  );
};

export const EmailPreviewFrame = ({ bodyHtml, minHeight = 420 }) => {
  const document = useMemo(() => buildPreviewDocument(bodyHtml), [bodyHtml]);

  return (
    <iframe
      title="Email preview"
      srcDoc={document}
      sandbox="allow-same-origin allow-popups"
      className="w-full rounded-lg border border-gray-200 bg-white"
      style={{ minHeight }}
      onLoad={(e) => {
        const frame = e.currentTarget;
        const height = frame.contentDocument?.body?.scrollHeight;
        if (height) frame.style.height = `${Math.max(minHeight, height + 40)}px`;
      }}
    />
  );
};

const EmailPreview = ({
  open,
  onClose,
  subject,
  bodyHtml,
  senderLabel,
  priority,
  recipients,
  attachments,
  unresolvedPlaceholders = [],
}) => (
  <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" scroll="paper">
    <DialogTitle className="flex items-center justify-between !pb-2">
      <span className="text-base font-semibold text-gray-800">Email preview</span>
      <IconButton onClick={onClose} size="small" aria-label="Close preview">
        <X size={18} />
      </IconButton>
    </DialogTitle>

    <DialogContent dividers>
      {unresolvedPlaceholders.length > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          These placeholders have no value yet: {unresolvedPlaceholders.join(", ")}
        </div>
      )}

      <div className="mb-4 space-y-1.5 rounded-lg border border-gray-200 bg-gray-50 p-3">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-gray-900">{subject || "(no subject)"}</h3>
          {priority === "High" && (
            <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">High priority</span>
          )}
        </div>
        <div className="flex gap-2 text-sm">
          <span className="w-12 shrink-0 text-gray-500">From:</span>
          <span className="text-gray-800">{senderLabel}</span>
        </div>
        <RecipientLine type="TO" names={recipients?.TO} />
        <RecipientLine type="CC" names={recipients?.CC} />
        <RecipientLine type="BCC" names={recipients?.BCC} />
        {recipients?.BCC?.length > 0 && (
          <p className="pl-14 text-xs text-gray-500">BCC recipients are hidden from everyone else.</p>
        )}
      </div>

      <EmailPreviewFrame bodyHtml={bodyHtml} />

      {attachments?.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-medium text-gray-700">
            <Paperclip size={15} /> {attachments.length} attachment{attachments.length === 1 ? "" : "s"}
          </div>
          <div className="flex flex-wrap gap-2">
            {attachments.map((a) => (
              <span key={a.key || a.id} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700">
                {a.fileName} <span className="text-gray-400">({formatFileSize(a.fileSize)})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </DialogContent>
  </Dialog>
);

export default EmailPreview;
