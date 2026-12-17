import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Select from "react-select";
import { Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Tooltip } from "@mui/material";
import { Copy, Eye, Loader2, Pencil, Plus, Power, Search, Trash2, X } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import MessageBox from "../MessageBox";
import {
  deleteAdministrativeEmailTemplate,
  getAdministrativeEmailTemplates,
  getAdministrativeEmailUsers,
  getEmailApiErrorMessage,
  saveAdministrativeEmailTemplate,
  setAdministrativeEmailTemplateStatus,
} from "../api/emailCommunicationApi";
import EmailRichTextEditor from "./Components/EmailRichTextEditor";
import EmailPreview from "./Components/EmailPreview";
import {
  createInlineImageCache,
  externalizeInlineImages,
  extractPlaceholders,
  formatDateTime,
  hasVisibleContent,
  hydrateInlineImages,
  releaseInlineImageCache,
} from "./Components/emailHtmlUtils";

// =====================================================================
// Administration > Email Communication > Email Templates
// Create, edit, duplicate, preview, activate/deactivate and delete
// reusable administrative email templates.
// =====================================================================

const EMPTY_TEMPLATE = {
  id: null,
  templateName: "",
  category: "",
  subject: "",
  bodyHtml: "",
  defaultCC: [],
  defaultBCC: [],
  isActive: true,
};

const multiSelectStyles = {
  control: (base) => ({ ...base, minHeight: 40, borderRadius: 8, borderColor: "#e5e7eb" }),
  valueContainer: (base) => ({ ...base, maxHeight: 90, overflowY: "auto" }),
  multiValue: (base) => ({ ...base, backgroundColor: "#eff6ff", borderRadius: 999 }),
  menuPortal: (base) => ({ ...base, zIndex: 1500 }),
};

const splitEmails = (value) =>
  String(value || "")
    .split(/[,;]/)
    .map((e) => e.trim())
    .filter(Boolean);

const EmailTemplates = ({ access, token }) => {
  const { showMessage } = useMessageBox();
  const canManage = Boolean(access?.canManageTemplates);

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState([]);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_TEMPLATE);
  const [editorInitial, setEditorInitial] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const [preview, setPreview] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const bodyRef = useRef("");
  const [bodyHtml, setBodyHtml] = useState("");
  const imageCache = useRef(createInlineImageCache());

  useEffect(() => {
    const cache = imageCache.current;
    return () => releaseInlineImageCache(cache);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [templateList, userResponse] = await Promise.all([
        getAdministrativeEmailTemplates(token, canManage),
        canManage ? getAdministrativeEmailUsers(token) : Promise.resolve({ users: [] }),
      ]);
      setTemplates(templateList || []);
      setUsers(userResponse?.users || []);
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "Templates could not be loaded."), MESSAGE_TYPES.ERROR);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, canManage]);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(
    () => [...new Set(templates.map((t) => t.category).filter(Boolean))].sort(),
    [templates]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (!category || t.category === category) &&
        (!term || `${t.templateName} ${t.subject} ${t.category}`.toLowerCase().includes(term))
    );
  }, [templates, search, category]);

  const userOptions = useMemo(
    () => users.map((u) => ({ value: u.emailId, label: `${u.fullName || u.emailId} <${u.emailId}>` })),
    [users]
  );

  const emailOptions = (emails) =>
    emails.map((email) => userOptions.find((o) => o.value.toLowerCase() === email.toLowerCase()) || { value: email, label: email });

  const formPlaceholders = useMemo(() => extractPlaceholders(form.subject, bodyHtml), [form.subject, bodyHtml]);

  // ---------------------------------------------------------------

  const openEditor = async (template, duplicate = false) => {
    const source = template || EMPTY_TEMPLATE;
    setForm({
      id: duplicate ? null : source.id,
      templateName: duplicate ? `Copy of ${source.templateName}`.slice(0, 150) : source.templateName,
      category: source.category || "",
      subject: source.subject || "",
      bodyHtml: source.bodyHtml || "",
      defaultCC: splitEmails(source.defaultCC),
      defaultBCC: splitEmails(source.defaultBCC),
      isActive: duplicate ? true : source.isActive ?? true,
    });

    const hydrated = await hydrateInlineImages(source.bodyHtml || "", token, imageCache.current);
    bodyRef.current = hydrated;
    setBodyHtml(hydrated);
    setEditorInitial(hydrated);
    setEditorKey((k) => k + 1);
    setEditorOpen(true);
  };

  const openPreview = async (template) => {
    const hydrated = await hydrateInlineImages(template.bodyHtml || "", token, imageCache.current);
    setPreview({ ...template, bodyHtml: hydrated });
  };

  const handleSave = async () => {
    const problems = [];
    if (!form.templateName.trim()) problems.push("Enter a template name.");
    if (!form.category.trim()) problems.push("Enter a category.");
    if (!form.subject.trim()) problems.push("Enter a subject.");
    if (!hasVisibleContent(bodyRef.current)) problems.push("Write the template message.");
    const overlap = form.defaultCC.filter((e) => form.defaultBCC.some((b) => b.toLowerCase() === e.toLowerCase()));
    if (overlap.length) problems.push(`These addresses are in both Default CC and BCC: ${overlap.join(", ")}`);

    if (problems.length) {
      showMessage(problems.join("\n"), MESSAGE_TYPES.WARNING);
      return;
    }

    setSaving(true);
    try {
      const { html } = await externalizeInlineImages(bodyRef.current, token, imageCache.current);
      await saveAdministrativeEmailTemplate(token, {
        id: form.id,
        templateName: form.templateName.trim(),
        category: form.category.trim(),
        subject: form.subject.trim(),
        bodyHtml: html,
        defaultCC: form.defaultCC.join(","),
        defaultBCC: form.defaultBCC.join(","),
        isActive: form.isActive,
      });
      setEditorOpen(false);
      showMessage("Template saved.", MESSAGE_TYPES.INFO);
      load();
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "The template could not be saved."), MESSAGE_TYPES.ERROR);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (template) => {
    setBusyId(template.id);
    try {
      await setAdministrativeEmailTemplateStatus(token, template.id, !template.isActive);
      setTemplates((list) => list.map((t) => (t.id === template.id ? { ...t, isActive: !t.isActive } : t)));
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "The template status could not be changed."), MESSAGE_TYPES.ERROR);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    const template = toDelete;
    setToDelete(null);
    setBusyId(template.id);
    try {
      await deleteAdministrativeEmailTemplate(token, template.id);
      setTemplates((list) => list.filter((t) => t.id !== template.id));
      showMessage("Template deleted.", MESSAGE_TYPES.INFO);
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "The template could not be deleted."), MESSAGE_TYPES.ERROR);
    } finally {
      setBusyId(null);
    }
  };

  // ---------------------------------------------------------------

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative w-full max-w-xs">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              className="h-9 w-full rounded-lg border border-gray-200 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 rounded-lg border border-gray-200 px-3 text-sm text-gray-700 outline-none focus:border-blue-500"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={16} /> New template
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 size={18} className="animate-spin" /> Loading templates...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-gray-500">No templates found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Template</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50/60">
                    <td className="px-4 py-3 font-medium text-gray-900">{t.templateName}</td>
                    <td className="px-4 py-3 text-gray-600">{t.category}</td>
                    <td className="max-w-xs truncate px-4 py-3 text-gray-600" title={t.subject}>
                      {t.subject}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          t.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {t.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                      {formatDateTime(t.updatedOn || t.createdOn)}
                      <div className="text-xs text-gray-400">{t.updatedByName || t.createdByName || t.createdBy}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Tooltip title="Preview">
                        <IconButton size="small" onClick={() => openPreview(t)}>
                          <Eye size={16} />
                        </IconButton>
                      </Tooltip>
                      {canManage && (
                        <>
                          <Tooltip title="Edit">
                            <IconButton size="small" onClick={() => openEditor(t)} disabled={busyId === t.id}>
                              <Pencil size={16} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Duplicate">
                            <IconButton size="small" onClick={() => openEditor(t, true)} disabled={busyId === t.id}>
                              <Copy size={16} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title={t.isActive ? "Deactivate" : "Activate"}>
                            <IconButton size="small" onClick={() => toggleActive(t)} disabled={busyId === t.id}>
                              <Power size={16} className={t.isActive ? "text-green-600" : "text-gray-400"} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton size="small" onClick={() => setToDelete(t)} disabled={busyId === t.id}>
                              <Trash2 size={16} className="text-red-500" />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------------- editor ---------------- */}
      <Dialog open={editorOpen} onClose={saving ? undefined : () => setEditorOpen(false)} fullWidth maxWidth="lg" scroll="paper">
        <DialogTitle className="flex items-center justify-between !pb-2">
          <span className="text-base font-semibold text-gray-800">{form.id ? "Edit template" : "New template"}</span>
          <IconButton size="small" onClick={() => setEditorOpen(false)} disabled={saving} aria-label="Close">
            <X size={18} />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Template name *</label>
              <input
                value={form.templateName}
                maxLength={150}
                onChange={(e) => setForm((f) => ({ ...f, templateName: e.target.value }))}
                className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Category *</label>
              <input
                value={form.category}
                maxLength={100}
                list="email-template-categories"
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-blue-500"
              />
              <datalist id="email-template-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="flex items-end">
              <label className="flex h-10 cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-gray-300"
                />
                Active (available in Send Email)
              </label>
            </div>
            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-medium text-gray-600">Subject *</label>
              <input
                value={form.subject}
                maxLength={500}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div className="md:col-span-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Default CC</label>
                <Select
                  isMulti
                  options={userOptions}
                  value={emailOptions(form.defaultCC)}
                  onChange={(v) => setForm((f) => ({ ...f, defaultCC: (v || []).map((o) => o.value) }))}
                  styles={multiSelectStyles}
                  menuPortalTarget={document.body}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Default BCC</label>
                <Select
                  isMulti
                  options={userOptions}
                  value={emailOptions(form.defaultBCC)}
                  onChange={(v) => setForm((f) => ({ ...f, defaultBCC: (v || []).map((o) => o.value) }))}
                  styles={multiSelectStyles}
                  menuPortalTarget={document.body}
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>

          <div className="mt-4">
            <EmailRichTextEditor
              value={editorInitial}
              resetKey={`template-${editorKey}`}
              height={380}
              onChange={(html) => {
                bodyRef.current = html;
                setBodyHtml(html);
              }}
            />
          </div>

          <div className="mt-3 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
            <span className="font-medium text-gray-700">Placeholders: </span>
            {formPlaceholders.length ? (
              formPlaceholders.map((p) => (
                <span key={p} className="mr-1.5 inline-block rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-blue-700 ring-1 ring-gray-200">
                  {`{{${p}}}`}
                </span>
              ))
            ) : (
              <span>
                none. Type values such as {"{{MaintenanceDate}}"}, {"{{StartTime}}"}, {"{{EndTime}}"}, {"{{ApplicationName}}"} or{" "}
                {"{{SupportContact}}"}; the sender fills them in before sending.
              </span>
            )}
          </div>
        </DialogContent>
        <DialogActions className="!px-6 !py-3">
          <button
            type="button"
            onClick={() => setEditorOpen(false)}
            disabled={saving}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving && <Loader2 size={16} className="animate-spin" />} Save template
          </button>
        </DialogActions>
      </Dialog>

      <EmailPreview
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        subject={preview?.subject}
        bodyHtml={preview?.bodyHtml}
        senderLabel="Girikand CRM (system mailbox)"
        recipients={{ CC: splitEmails(preview?.defaultCC), BCC: splitEmails(preview?.defaultBCC) }}
        attachments={[]}
        unresolvedPlaceholders={preview ? extractPlaceholders(preview.subject, preview.bodyHtml) : []}
      />

      <MessageBox
        show={Boolean(toDelete)}
        type={MESSAGE_TYPES.QUESTION}
        message={`Delete the template "${toDelete?.templateName}"? Emails already sent from it are not affected.`}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        confirmMode
      />
    </div>
  );
};

export default EmailTemplates;
