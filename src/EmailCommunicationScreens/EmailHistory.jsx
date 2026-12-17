import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Search } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import {
  getAdministrativeEmailHistory,
  getAdministrativeEmailTemplates,
  getAdministrativeEmailUsers,
  getEmailApiErrorMessage,
} from "../api/emailCommunicationApi";
import EmailDetailsDialog, { StatusBadge } from "./Components/EmailDetailsDialog";
import { formatDateTime, STATUS_LABELS } from "./Components/emailHtmlUtils";

// =====================================================================
// Administration > Email Communication > Email History
// All administrative emails the user may see (own, or all with the
// ViewAllHistory permission), with filters and recipient-wise details.
// =====================================================================

const STATUSES = ["Queued", "Processing", "Sent", "PartiallyFailed", "Failed"];
const PAGE_SIZE = 20;

const EMPTY_FILTER = { fromDate: "", toDate: "", sentBy: "", subject: "", templateId: "", status: "" };

const inputClass = "h-9 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-blue-500";

const EmailHistory = ({ access, token, highlightId }) => {
  const { showMessage } = useMessageBox();

  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [applied, setApplied] = useState(EMPTY_FILTER);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], totalCount: 0, canViewAllHistory: false });
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    Promise.all([
      access?.canViewAllHistory ? getAdministrativeEmailUsers(token) : Promise.resolve({ users: [] }),
      access?.canSend || access?.canManageTemplates
        ? getAdministrativeEmailTemplates(token, Boolean(access?.canManageTemplates))
        : Promise.resolve([]),
    ])
      .then(([userResponse, templateList]) => {
        setUsers(userResponse?.users || []);
        setTemplates(templateList || []);
      })
      .catch(() => {
        // Filters stay usable without these lists.
      });
  }, [token, access]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = { pageNumber: page, pageSize: PAGE_SIZE };
        Object.entries(applied).forEach(([key, value]) => {
          if (value !== "" && value != null) params[key] = value;
        });
        const result = await getAdministrativeEmailHistory(token, params);
        setData(result || { items: [], totalCount: 0 });
      } catch (error) {
        if (!silent) showMessage(getEmailApiErrorMessage(error, "Email history could not be loaded."), MESSAGE_TYPES.ERROR);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, page, applied]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Refresh quietly while emails on this page are still being sent.
  useEffect(() => {
    const active = (data.items || []).some((i) => i.status === "Queued" || i.status === "Processing");
    if (!active) return undefined;
    const timer = setInterval(() => load(true), 15000);
    return () => clearInterval(timer);
  }, [data, load]);

  useEffect(() => {
    if (highlightId) setSelectedId(Number(highlightId));
  }, [highlightId]);

  const totalPages = Math.max(1, Math.ceil((data.totalCount || 0) / PAGE_SIZE));

  const applyFilter = (e) => {
    e?.preventDefault();
    if (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) {
      showMessage("'From' date must be on or before 'To' date.", MESSAGE_TYPES.WARNING);
      return;
    }
    setPage(1);
    setApplied(filter);
  };

  return (
    <div className="space-y-4 pb-6">
      <form onSubmit={applyFilter} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">From</label>
            <input type="date" value={filter.fromDate} onChange={(e) => setFilter((f) => ({ ...f, fromDate: e.target.value }))} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">To</label>
            <input type="date" value={filter.toDate} onChange={(e) => setFilter((f) => ({ ...f, toDate: e.target.value }))} className={inputClass} />
          </div>
          {data.canViewAllHistory && (
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Sent by</label>
              <select value={filter.sentBy} onChange={(e) => setFilter((f) => ({ ...f, sentBy: e.target.value }))} className={inputClass}>
                <option value="">Anyone</option>
                {users.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.fullName || u.emailId}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Subject</label>
            <input value={filter.subject} onChange={(e) => setFilter((f) => ({ ...f, subject: e.target.value }))} placeholder="Contains..." className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Template</label>
            <select value={filter.templateId} onChange={(e) => setFilter((f) => ({ ...f, templateId: e.target.value }))} className={inputClass}>
              <option value="">Any</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.templateName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Status</label>
            <select value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))} className={inputClass}>
              <option value="">Any</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s] || s}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setFilter(EMPTY_FILTER);
              setApplied(EMPTY_FILTER);
              setPage(1);
            }}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Clear
          </button>
          <button type="button" onClick={() => load()} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
            <RefreshCw size={14} /> Refresh
          </button>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">
            <Search size={14} /> Search
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 size={18} className="animate-spin" /> Loading history...
          </div>
        ) : data.items.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-gray-500">No emails found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Template</th>
                  <th className="px-4 py-3">Sent by</th>
                  <th className="px-4 py-3">Sent on</th>
                  <th className="px-3 py-3 text-center">To</th>
                  <th className="px-3 py-3 text-center">CC</th>
                  <th className="px-3 py-3 text-center">BCC</th>
                  <th className="px-3 py-3 text-center">Files</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.items.map((item) => (
                  <tr key={item.id} onClick={() => setSelectedId(item.id)} className="cursor-pointer hover:bg-blue-50/40">
                    <td className="px-4 py-3 text-gray-500">#{item.id}</td>
                    <td className="max-w-sm truncate px-4 py-3 font-medium text-gray-900" title={item.subject}>
                      {item.subject}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{item.templateName || "-"}</td>
                    <td className="px-4 py-3 text-gray-600">{item.sentByName || item.sentBy}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-500">{formatDateTime(item.sentOn)}</td>
                    <td className="px-3 py-3 text-center text-gray-700">{item.toCount}</td>
                    <td className="px-3 py-3 text-center text-gray-700">{item.ccCount}</td>
                    <td className="px-3 py-3 text-center text-gray-700">{item.bccCount}</td>
                    <td className="px-3 py-3 text-center text-gray-700">{item.attachmentCount}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                      {item.failedCount > 0 && <div className="mt-0.5 text-[11px] text-red-600">{item.failedCount} failed</div>}
                      {item.pendingCount > 0 && ["Queued", "Processing"].includes(item.status) && (
                        <div className="mt-0.5 text-[11px] text-amber-600">{item.pendingCount} pending</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2.5 text-sm text-gray-600">
          <span>{data.totalCount} email{data.totalCount === 1 ? "" : "s"}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {selectedId && (
        <EmailDetailsDialog
          emailId={selectedId}
          token={token}
          canRetry={Boolean(access?.canSend)}
          onClose={() => setSelectedId(null)}
          onChanged={() => load(true)}
          onError={(msg) => showMessage(msg, MESSAGE_TYPES.ERROR)}
          onInfo={(msg) => showMessage(msg, MESSAGE_TYPES.INFO)}
        />
      )}
    </div>
  );
};

export default EmailHistory;
