import React, { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Download, Info, Loader2, Paperclip, RefreshCw, X } from "lucide-react";
import { getAdministrativeEmailDetails, getEmailApiErrorMessage, retryAdministrativeEmail } from "../../api/emailCommunicationApi";
import { EmailPreviewFrame } from "./EmailPreview";
import { downloadEmailAttachment } from "./EmailAttachment";
import {
  createInlineImageCache,
  formatDateTime,
  formatFileSize,
  hydrateInlineImages,
  RECIPIENT_LABELS,
  releaseInlineImageCache,
  STATUS_LABELS,
  STATUS_STYLES,
} from "./emailHtmlUtils";

// =====================================================================
// Details of one sent email: header, body, recipients with their
// sending status / failure reason, attachments and the audit log.
// BCC recipients are returned by the API only to the sender and to
// users with the ViewBcc permission.
// =====================================================================

export const StatusBadge = ({ status }) => (
  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status] || "bg-gray-100 text-gray-600"}`}>
    {STATUS_LABELS[status] || status}
  </span>
);

const InfoRow = ({ label, children }) => (
  <div className="flex gap-2 text-sm">
    <span className="w-28 shrink-0 text-gray-500">{label}</span>
    <span className="min-w-0 break-words text-gray-800">{children}</span>
  </div>
);

const EmailDetailsDialog = ({ emailId, token, canRetry, onClose, onChanged, onError, onInfo }) => {
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(null);
  const [bodyHtml, setBodyHtml] = useState("");
  const [tab, setTab] = useState("TO");
  const [retrying, setRetrying] = useState(false);
  const imageCache = useRef(createInlineImageCache());

  useEffect(() => {
    const cache = imageCache.current;
    return () => releaseInlineImageCache(cache);
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const data = await getAdministrativeEmailDetails(token, emailId);
      setDetails(data);
      setBodyHtml(await hydrateInlineImages(data.bodyHtml, token, imageCache.current));
    } catch (error) {
      onError?.(getEmailApiErrorMessage(error, "The email details could not be loaded."));
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (emailId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailId]);

  const tabs = useMemo(() => {
    const list = ["TO", "CC"];
    if (details?.bccVisible) list.push("BCC");
    return list;
  }, [details]);

  const recipients = (details?.recipients || []).filter((r) => r.recipientType === tab);
  const attachments = (details?.attachments || []).filter((a) => !a.isInline);
  const failedCount = (details?.recipients || []).filter((r) => r.sendingStatus === "Failed").length;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      const result = await retryAdministrativeEmail(token, emailId);
      onInfo?.(result?.message || "Failed recipients have been queued again.");
      await load();
      onChanged?.();
    } catch (error) {
      onError?.(getEmailApiErrorMessage(error, "The email could not be retried."));
    } finally {
      setRetrying(false);
    }
  };

  return (
    <Dialog open={Boolean(emailId)} onClose={onClose} fullWidth maxWidth="lg" scroll="paper">
      <DialogTitle className="flex items-center justify-between !pb-2">
        <span className="text-base font-semibold text-gray-800">Email #{emailId}</span>
        <IconButton size="small" onClick={onClose} aria-label="Close">
          <X size={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {loading || !details ? (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 size={18} className="animate-spin" /> Loading...
          </div>
        ) : (
          <div className="space-y-5">
            {/* header */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="space-y-1.5 rounded-xl border border-gray-200 bg-gray-50 p-4 lg:col-span-2">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold text-gray-900">{details.subject}</h3>
                  <StatusBadge status={details.status} />
                </div>
                <InfoRow label="Sent by">{details.createdByName || details.createdBy}</InfoRow>
                <InfoRow label="From">
                  {details.senderDisplayName ? `${details.senderDisplayName} <${details.senderEmail}>` : details.senderEmail || "-"}
                </InfoRow>
                <InfoRow label="Template">{details.templateName || "-"}</InfoRow>
                <InfoRow label="Priority">{details.priority}</InfoRow>
                <InfoRow label="Queued on">{formatDateTime(details.queuedOn)}</InfoRow>
                <InfoRow label="Completed on">{formatDateTime(details.completedOn)}</InfoRow>
                {details.lastError && <InfoRow label="Last error"><span className="text-red-700">{details.lastError}</span></InfoRow>}
              </div>

              <div className="rounded-xl border border-gray-200 p-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  {["TO", "CC", "BCC"].map((type) => (
                    <div key={type} className="rounded-lg bg-gray-50 py-2">
                      <div className="text-lg font-semibold text-gray-900">
                        {type === "TO" ? details.toCount : type === "CC" ? details.ccCount : details.bccCount}
                      </div>
                      <div className="text-xs text-gray-500">{RECIPIENT_LABELS[type]}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-xs text-gray-500">
                  <Info size={14} className="mt-px shrink-0" />
                  "Sent" means the mail server accepted the email. The mail server does not confirm delivery to the inbox.
                </p>
                {canRetry && failedCount > 0 && ["Failed", "PartiallyFailed"].includes(details.status) && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={retrying}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                  >
                    {retrying ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    Retry {failedCount} failed recipient{failedCount === 1 ? "" : "s"}
                  </button>
                )}
              </div>
            </div>

            {/* recipients */}
            <div>
              <div className="mb-2 flex items-center gap-1 border-b border-gray-200">
                {tabs.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                      tab === t ? "border-blue-600 font-medium text-blue-700" : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    {RECIPIENT_LABELS[t]} ({(details.recipients || []).filter((r) => r.recipientType === t).length})
                  </button>
                ))}
                {!details.bccVisible && details.bccCount === 0 && (
                  <span className="ml-auto text-xs text-gray-400">BCC recipients are visible to authorized administrators only.</span>
                )}
              </div>
              {recipients.length === 0 ? (
                <p className="py-4 text-center text-sm text-gray-500">No recipients.</p>
              ) : (
                <div className="max-h-72 overflow-auto rounded-lg border border-gray-200">
                  <table className="min-w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Email</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Sent on</th>
                        <th className="px-3 py-2">Failure reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {recipients.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 text-gray-800">{r.displayName || "-"}</td>
                          <td className="px-3 py-2 text-gray-600">{r.emailAddress}</td>
                          <td className="px-3 py-2"><StatusBadge status={r.sendingStatus} /></td>
                          <td className="whitespace-nowrap px-3 py-2 text-gray-500">{formatDateTime(r.sentOn)}</td>
                          <td className="px-3 py-2 text-xs text-red-700">{r.failureReason || ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* attachments */}
            {attachments.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                  <Paperclip size={15} /> Attachments
                </div>
                <div className="flex flex-wrap gap-2">
                  {attachments.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => downloadEmailAttachment(token, a, onError)}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                    >
                      <Download size={14} /> {a.fileName} <span className="text-gray-400">({formatFileSize(a.fileSize)})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* body */}
            <div>
              <div className="mb-2 text-sm font-medium text-gray-700">Message</div>
              <EmailPreviewFrame bodyHtml={bodyHtml} minHeight={320} />
            </div>

            {/* log */}
            <div>
              <div className="mb-2 text-sm font-medium text-gray-700">Activity</div>
              <ol className="space-y-1.5 border-l border-gray-200 pl-4">
                {(details.logs || []).map((log) => (
                  <li key={log.id} className="text-xs text-gray-600">
                    <span className="font-medium text-gray-800">{log.eventType}</span>
                    <span className="text-gray-400"> · {formatDateTime(log.createdOn)}</span>
                    {log.message && <div className="text-gray-500">{log.message}</div>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default EmailDetailsDialog;
