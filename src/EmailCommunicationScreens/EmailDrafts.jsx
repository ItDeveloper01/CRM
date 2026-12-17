import React, { useCallback, useEffect, useState } from "react";
import { FilePenLine, Loader2, Trash2 } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import MessageBox from "../MessageBox";
import { deleteAdministrativeEmailDraft, getAdministrativeEmailDrafts, getEmailApiErrorMessage } from "../api/emailCommunicationApi";
import { formatDateTime } from "./Components/emailHtmlUtils";

// =====================================================================
// Administration > Email Communication > Drafts
// The user's own saved drafts: open to continue composing, or delete.
// =====================================================================

const EmailDrafts = ({ token, onOpenDraft }) => {
  const { showMessage } = useMessageBox();
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setDrafts((await getAdministrativeEmailDrafts(token)) || []);
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "Drafts could not be loaded."), MESSAGE_TYPES.ERROR);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const confirmDelete = async () => {
    const draft = toDelete;
    setToDelete(null);
    try {
      await deleteAdministrativeEmailDraft(token, draft.id);
      setDrafts((list) => list.filter((d) => d.id !== draft.id));
      showMessage("Draft deleted.", MESSAGE_TYPES.INFO);
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "The draft could not be deleted."), MESSAGE_TYPES.ERROR);
    }
  };

  return (
    <div className="pb-6">
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 size={18} className="animate-spin" /> Loading drafts...
          </div>
        ) : drafts.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-1 text-sm text-gray-500">
            <span>You have no saved drafts.</span>
            <span className="text-xs text-gray-400">Use "Save as draft" on the Send Email tab to continue an email later.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Template</th>
                  <th className="px-3 py-3 text-center">To</th>
                  <th className="px-3 py-3 text-center">CC</th>
                  <th className="px-3 py-3 text-center">BCC</th>
                  <th className="px-3 py-3 text-center">Files</th>
                  <th className="px-4 py-3">Last saved</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {drafts.map((d) => (
                  <tr key={d.id} className="hover:bg-gray-50/60">
                    <td className="max-w-sm truncate px-4 py-3 font-medium text-gray-900">
                      <button type="button" onClick={() => onOpenDraft(d.id)} className="truncate text-left hover:text-blue-700 hover:underline">
                        {d.subject || "(no subject)"}
                      </button>
                      {d.priority === "High" && <span className="ml-2 rounded-full bg-red-50 px-1.5 py-0.5 text-[11px] text-red-700">High</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{d.templateName || "-"}</td>
                    <td className="px-3 py-3 text-center">{d.toCount}</td>
                    <td className="px-3 py-3 text-center">{d.ccCount}</td>
                    <td className="px-3 py-3 text-center">{d.bccCount}</td>
                    <td className="px-3 py-3 text-center">{d.attachmentCount}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-500">{formatDateTime(d.updatedOn || d.createdOn)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDraft(d.id)}
                        className="mr-2 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                      >
                        <FilePenLine size={14} /> Open
                      </button>
                      <button
                        type="button"
                        onClick={() => setToDelete(d)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-100 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <MessageBox
        show={Boolean(toDelete)}
        type={MESSAGE_TYPES.QUESTION}
        message={`Delete the draft "${toDelete?.subject || "(no subject)"}"?`}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        confirmMode
      />
    </div>
  );
};

export default EmailDrafts;
