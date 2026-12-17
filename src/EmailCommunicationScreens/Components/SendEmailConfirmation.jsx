import React, { useEffect, useState } from "react";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { AlertTriangle, Loader2, Send } from "lucide-react";

// =====================================================================
// Confirmation before sending: subject, To / CC / BCC counts and
// attachment count. Large recipient lists (or all active users) need an
// extra tick before the Send button is enabled.
// =====================================================================

const CountTile = ({ label, value }) => (
  <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-center">
    <div className="text-xl font-semibold text-gray-900">{value}</div>
    <div className="text-xs text-gray-500">{label}</div>
  </div>
);

const SendEmailConfirmation = ({
  open,
  onCancel,
  onConfirm,
  sending,
  subject,
  toCount,
  ccCount,
  bccCount,
  attachmentCount,
  priority,
  isLargeList,
  includesAllUsers,
}) => {
  const [confirmedLarge, setConfirmedLarge] = useState(false);
  const total = toCount + ccCount + bccCount;

  useEffect(() => {
    if (open) setConfirmedLarge(false);
  }, [open]);

  const needsExtraConfirmation = isLargeList || includesAllUsers;

  return (
    <Dialog open={open} onClose={sending ? undefined : onCancel} fullWidth maxWidth="sm">
      <DialogTitle className="!pb-1 text-base font-semibold text-gray-800">Send this email?</DialogTitle>

      <DialogContent>
        <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">Subject</p>
        <p className="mb-4 break-words text-sm font-medium text-gray-900">{subject}</p>

        <div className="grid grid-cols-4 gap-2">
          <CountTile label="To" value={toCount} />
          <CountTile label="CC" value={ccCount} />
          <CountTile label="BCC" value={bccCount} />
          <CountTile label="Attachments" value={attachmentCount} />
        </div>

        {priority === "High" && <p className="mt-3 text-sm text-red-700">This email is marked as high priority.</p>}

        {needsExtraConfirmation && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <div className="flex items-start gap-2 text-sm text-amber-800">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>
                {includesAllUsers
                  ? `This email goes to all ${total} active CRM users.`
                  : `This email goes to ${total} recipients.`}{" "}
                It cannot be recalled once it is sent.
              </span>
            </div>
            <label className="mt-2 flex cursor-pointer items-center gap-2 pl-6 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={confirmedLarge}
                onChange={(e) => setConfirmedLarge(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              I confirm sending this email to {total} recipients.
            </label>
          </div>
        )}
      </DialogContent>

      <DialogActions className="!px-6 !pb-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={sending}
          className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(needsExtraConfirmation && confirmedLarge)}
          disabled={sending || (needsExtraConfirmation && !confirmedLarge)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          {sending ? "Sending..." : "Send email"}
        </button>
      </DialogActions>
    </Dialog>
  );
};

export default SendEmailConfirmation;
