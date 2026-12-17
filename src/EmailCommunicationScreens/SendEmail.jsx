import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Select from "react-select";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { Eye, FileText, Loader2, Mail, Paperclip, Save, Send, Users, Braces, RotateCcw } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import MessageBox from "../MessageBox";
import {
  getAdministrativeEmailDetails,
  getAdministrativeEmailTemplates,
  getAdministrativeEmailUsers,
  getEmailApiErrorMessage,
  saveAdministrativeEmailDraft,
  sendAdministrativeEmail,
} from "../api/emailCommunicationApi";
import EmailRecipientSelector from "./Components/EmailRecipientSelector";
import EmailRichTextEditor from "./Components/EmailRichTextEditor";
import EmailAttachment from "./Components/EmailAttachment";
import EmailPreview from "./Components/EmailPreview";
import SendEmailConfirmation from "./Components/SendEmailConfirmation";
import EmailUserPickerDialog from "./Components/EmailUserPickerDialog";
import {
  createInlineImageCache,
  escapeHtml,
  externalizeInlineImages,
  extractPlaceholders,
  getUserStatus,
  getValue,
  hasVisibleContent,
  hydrateInlineImages,
  newIdempotencyKey,
  RECIPIENT_TYPES,
  releaseInlineImageCache,
  resolvePlaceholders,
} from "./Components/emailHtmlUtils";

// =====================================================================
// Administration > Email Communication > Send Email
// Compose an administrative email: template, To / CC / BCC, rich text,
// placeholders, attachments, preview, save as draft and send.
// Layout: subject and message on the left, recipients and attachments on
// the right (stacked on smaller screens). Files dropped anywhere on the
// page are attached; JPG/PNG dropped into the message are shown inline.
// =====================================================================

const EMPTY_RECIPIENTS = { TO: [], CC: [], BCC: [] };

const PRIORITY_OPTIONS = [
  { value: "Normal", label: "Normal" },
  { value: "High", label: "High" },
];

const fieldSelectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: 40,
    borderRadius: 8,
    borderColor: state.isFocused ? "#3b82f6" : "#e5e7eb",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(59,130,246,0.15)" : "none",
  }),
  menu: (base) => ({ ...base, zIndex: 40 }),
  menuPortal: (base) => ({ ...base, zIndex: 1400 }),
};

const Section = ({ icon: Icon, title, subtitle, children, right }) => (
  <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2.5">
        <div className="rounded-lg bg-blue-50 p-1.5 text-blue-600">
          <Icon size={16} />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
    {children}
  </section>
);

const signatureStorageKey = (userId) => `crm.emailSignature.${userId || "user"}`;

const SendEmail = ({ access, token, sessionUser, draftId: initialDraftId, onSent, onDraftChange }) => {
  const { showMessage } = useMessageBox();
  const userId = sessionUser?.user?.id || sessionUser?.user?.userId;
  const userName = sessionUser?.user?.name || sessionUser?.user?.firstName || "";

  // ---- master data ----
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [lookups, setLookups] = useState({ departments: [], verticals: [], roles: [], branches: [] });
  const [restricted, setRestricted] = useState(false);
  const [templates, setTemplates] = useState([]);

  // ---- email ----
  const [draftId, setDraftId] = useState(initialDraftId || null);
  const [templateId, setTemplateId] = useState(null);
  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState("Normal");
  const [recipients, setRecipients] = useState(EMPTY_RECIPIENTS);
  const [editorInitial, setEditorInitial] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [bodyHtml, setBodyHtml] = useState("");
  const [placeholderValues, setPlaceholderValues] = useState({});
  const [attachments, setAttachments] = useState([]);

  // ---- ui ----
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [signatureText, setSignatureText] = useState("");
  const [pickerTarget, setPickerTarget] = useState(null); // "TO" | "CC" | "BCC" while the user list is open

  const bodyRef = useRef("");
  const imageCache = useRef(createInlineImageCache());
  const attachmentsRef = useRef(null);
  const idempotencyKey = useRef(newIdempotencyKey());
  const busy = sending || savingDraft;

  useEffect(() => {
    const cache = imageCache.current;
    return () => releaseInlineImageCache(cache);
  }, []);

  const loadIntoEditor = useCallback(
    async (html) => {
      const hydrated = await hydrateInlineImages(html || "", token, imageCache.current);
      bodyRef.current = hydrated;
      setBodyHtml(hydrated);
      setEditorInitial(hydrated);
      setEditorKey((k) => k + 1);
    },
    [token]
  );

  const handleBodyChange = useCallback((html) => {
    bodyRef.current = html;
    setBodyHtml(html);
  }, []);

  // ---- initial load (users, templates, draft) ----
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const [userResponse, templateResponse] = await Promise.all([
          getAdministrativeEmailUsers(token),
          getAdministrativeEmailTemplates(token, false),
        ]);
        if (cancelled) return;

        setUsers(userResponse?.users || []);
        setLookups({
          departments: userResponse?.departments || [],
          verticals: userResponse?.verticals || [],
          roles: userResponse?.roles || [],
          branches: userResponse?.branches || [],
        });
        setRestricted(Boolean(userResponse?.isRestrictedToOwnDepartments));
        setTemplates(templateResponse || []);

        if (initialDraftId) {
          const draft = await getAdministrativeEmailDetails(token, initialDraftId);
          if (cancelled) return;

          if (draft?.status !== "Draft") {
            showMessage("This draft has already been sent.", MESSAGE_TYPES.WARNING);
            onDraftChange?.(null);
          } else {
            setDraftId(draft.id);
            setTemplateId(draft.templateId || null);
            setSubject(draft.subject || "");
            setPriority(draft.priority || "Normal");

            const next = { TO: [], CC: [], BCC: [] };
            (draft.recipients || []).forEach((r) => {
              if (r.userId && next[r.recipientType]) next[r.recipientType].push(r.userId);
            });
            setRecipients(next);

            try {
              setPlaceholderValues(draft.placeholderValuesJson ? JSON.parse(draft.placeholderValuesJson) || {} : {});
            } catch {
              setPlaceholderValues({});
            }

            setAttachments(
              (draft.attachments || [])
                .filter((a) => !a.isInline)
                .map((a) => ({ key: `att-${a.id}`, id: a.id, fileName: a.fileName, fileSize: a.fileSize, contentType: a.contentType }))
            );

            await loadIntoEditor(draft.bodyHtml);
          }
        }
      } catch (error) {
        if (!cancelled) showMessage(getEmailApiErrorMessage(error, "Email Communication could not be loaded."), MESSAGE_TYPES.ERROR);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, initialDraftId]);

  // ---- derived ----
  const userById = useMemo(() => new Map(users.map((u) => [u.userId, u])), [users]);

  // Several CRM accounts can share one mailbox; the server sends to each address once.
  const emailOf = useCallback(
    (id) => String(userById.get(id)?.emailId || id).trim().toLowerCase(),
    [userById]
  );

  // Which section each user is in. A user whose mailbox is already in another section
  // counts as being there too, so they cannot be added to a second section.
  const assignmentByUser = useMemo(() => {
    const map = {};
    const sectionByEmail = {};
    RECIPIENT_TYPES.forEach((type) =>
      recipients[type].forEach((id) => {
        map[id] = type;
        if (!sectionByEmail[emailOf(id)]) sectionByEmail[emailOf(id)] = type;
      })
    );
    users.forEach((u) => {
      const type = sectionByEmail[emailOf(u.userId)];
      if (type && !map[u.userId]) map[u.userId] = type;
    });
    return map;
  }, [recipients, users, emailOf]);

  const counts = useMemo(() => {
    const seen = new Set();
    const result = {};
    RECIPIENT_TYPES.forEach((type) => {
      result[type] = 0;
      recipients[type].forEach((id) => {
        const email = emailOf(id);
        if (!seen.has(email)) {
          seen.add(email);
          result[type] += 1;
        }
      });
    });
    return result;
  }, [recipients, emailOf]);

  const totalRecipients = counts.TO + counts.CC + counts.BCC;
  // "Everyone" means every active user's mailbox (inactive / suspended users are extra).
  const activeUserEmails = useMemo(
    () => new Set(users.filter((u) => getUserStatus(u) === "Active").map((u) => emailOf(u.userId))),
    [users, emailOf]
  );
  const selectedEmails = useMemo(
    () => new Set(RECIPIENT_TYPES.flatMap((t) => recipients[t].map(emailOf))),
    [recipients, emailOf]
  );
  const includesAllUsers =
    !restricted && activeUserEmails.size > 1 && [...activeUserEmails].every((e) => selectedEmails.has(e));
  const nonActiveSelected = useMemo(
    () =>
      RECIPIENT_TYPES.flatMap((t) => recipients[t]).filter((id) => getUserStatus(userById.get(id)) !== "Active").length,
    [recipients, userById]
  );
  const isLargeList = totalRecipients >= (access?.largeRecipientThreshold || 25);

  const placeholders = useMemo(() => extractPlaceholders(subject, bodyHtml), [subject, bodyHtml]);
  const missingPlaceholders = placeholders.filter((name) => !String(placeholderValues[name] ?? "").trim());

  const templateOptions = useMemo(
    () => templates.map((t) => ({ value: t.id, label: t.templateName, category: t.category })),
    [templates]
  );

  const uploadedAttachments = attachments.filter((a) => a.id);
  const uploading = attachments.some((a) => a.uploading);

  // ---- recipients ----
  const setSection = useCallback(
    (type, ids) => {
      setRecipients((current) => {
        const otherEmails = new Set(
          RECIPIENT_TYPES.filter((t) => t !== type).flatMap((t) => current[t].map(emailOf))
        );
        return { ...current, [type]: Array.from(new Set(ids)).filter((id) => !otherEmails.has(emailOf(id))) };
      });
    },
    [emailOf]
  );

  // Moves the user, and any account sharing their mailbox, to another section.
  const moveRecipient = useCallback(
    (id, from, to) => {
      setRecipients((current) => {
        const email = emailOf(id);
        const moving = current[from].filter((x) => emailOf(x) === email);
        return {
          ...current,
          [from]: current[from].filter((x) => emailOf(x) !== email),
          [to]: Array.from(new Set([...current[to], ...moving])),
        };
      });
    },
    [emailOf]
  );

  // From the user list: adds the users to one section, moving them (and any
  // account sharing their mailbox) out of the other sections.
  const addUsersToSection = useCallback(
    (type, ids) => {
      if (!ids.length) return;
      setRecipients((current) => {
        const emails = new Set(ids.map(emailOf));
        const next = {};
        RECIPIENT_TYPES.forEach((t) => {
          next[t] = t === type ? current[t] : current[t].filter((id) => !emails.has(emailOf(id)));
        });
        next[type] = Array.from(new Set([...next[type], ...ids]));
        return next;
      });
    },
    [emailOf]
  );

  const addDroppedFiles = useCallback((files) => attachmentsRef.current?.addFiles(files), []);

  // ---- templates ----
  const applyTemplate = async (template) => {
    setTemplateId(template.id);
    setSubject(template.subject || "");

    const emailToUser = new Map(users.map((u) => [String(u.emailId).toLowerCase(), u.userId]));
    const toIds = (list) =>
      String(list || "")
        .split(/[,;]/)
        .map((e) => emailToUser.get(e.trim().toLowerCase()))
        .filter(Boolean);

    const cc = toIds(template.defaultCC);
    const bcc = toIds(template.defaultBCC);
    if (cc.length || bcc.length) {
      setRecipients((current) => {
        const used = new Set([...current.TO, ...current.CC, ...current.BCC]);
        return {
          ...current,
          CC: [...current.CC, ...cc.filter((id) => !used.has(id))],
          BCC: [...current.BCC, ...bcc.filter((id) => !used.has(id) && !cc.includes(id))],
        };
      });
    }

    await loadIntoEditor(template.bodyHtml);
  };

  const handleTemplateChange = (option) => {
    if (!option) {
      setTemplateId(null);
      return;
    }
    const template = templates.find((t) => t.id === option.value);
    if (!template) return;

    if (hasVisibleContent(bodyRef.current) || subject.trim()) {
      setPendingTemplate(template);
    } else {
      applyTemplate(template);
    }
  };

  // ---- signature ----
  const getSignatureHtml = useCallback(() => {
    const saved = localStorage.getItem(signatureStorageKey(userId));
    const text = saved ?? (userName ? `Regards,\n${userName}` : "");
    if (!text.trim()) return "";
    return `<p>${text.split("\n").map(escapeHtml).join("<br>")}</p>`;
  }, [userId, userName]);

  const openSignatureEditor = useCallback(() => {
    setSignatureText(localStorage.getItem(signatureStorageKey(userId)) ?? (userName ? `Regards,\n${userName}` : ""));
    setSignatureOpen(true);
  }, [userId, userName]);

  // ---- request ----
  const buildRequest = async () => {
    const { html } = await externalizeInlineImages(bodyRef.current, token, imageCache.current);

    const values = {};
    placeholders.forEach((name) => (values[name] = placeholderValues[name] ?? ""));

    return {
      id: draftId,
      templateId,
      subject: subject.trim(),
      bodyHtml: html,
      priority,
      recipients: RECIPIENT_TYPES.flatMap((type) => recipients[type].map((id) => ({ userId: id, recipientType: type }))),
      attachmentIds: uploadedAttachments.map((a) => a.id),
      placeholderValues: values,
    };
  };

  const resetComposer = () => {
    setDraftId(null);
    setTemplateId(null);
    setSubject("");
    setPriority("Normal");
    setRecipients(EMPTY_RECIPIENTS);
    setPlaceholderValues({});
    setAttachments([]);
    bodyRef.current = "";
    setBodyHtml("");
    setEditorInitial("");
    setEditorKey((k) => k + 1);
    idempotencyKey.current = newIdempotencyKey();
    onDraftChange?.(null);
  };

  const validateForSend = () => {
    const problems = [];
    if (!subject.trim()) problems.push("Enter a subject.");
    if (!hasVisibleContent(bodyRef.current)) problems.push("Write the email message.");
    if (totalRecipients === 0) problems.push("Select at least one recipient.");
    if (missingPlaceholders.length) problems.push(`Fill in the placeholders: ${missingPlaceholders.join(", ")}.`);
    if (uploading) problems.push("Wait for the attachments to finish uploading.");
    return problems;
  };

  const handleSendClick = () => {
    const problems = validateForSend();
    if (problems.length) {
      showMessage(problems.join("\n"), MESSAGE_TYPES.WARNING);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSend = async (confirmedLarge) => {
    if (sending) return;
    setSending(true);
    try {
      const request = await buildRequest();
      const result = await sendAdministrativeEmail(token, {
        ...request,
        idempotencyKey: idempotencyKey.current,
        confirmLargeRecipientList: Boolean(confirmedLarge),
      });

      setConfirmOpen(false);
      showMessage(getValue(result, "message") || "Your email has been queued and will be sent shortly.", MESSAGE_TYPES.INFO);
      resetComposer();
      onSent?.(getValue(result, "emailId"));
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "The email could not be sent."), MESSAGE_TYPES.ERROR);
    } finally {
      setSending(false);
    }
  };

  const handleSaveDraft = async () => {
    if (savingDraft) return;
    if (uploading) {
      showMessage("Wait for the attachments to finish uploading.", MESSAGE_TYPES.WARNING);
      return;
    }
    setSavingDraft(true);
    try {
      const result = await saveAdministrativeEmailDraft(token, await buildRequest());
      const id = getValue(result, "emailId");
      setDraftId(id);
      onDraftChange?.(id);
      showMessage(getValue(result, "message") || "Draft saved.", MESSAGE_TYPES.INFO);
    } catch (error) {
      showMessage(getEmailApiErrorMessage(error, "The draft could not be saved."), MESSAGE_TYPES.ERROR);
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePreview = () => {
    setPreviewHtml(resolvePlaceholders(bodyRef.current, placeholderValues, true));
    setPreviewOpen(true);
  };

  const recipientNames = useMemo(() => {
    const names = {};
    RECIPIENT_TYPES.forEach((type) => {
      names[type] = recipients[type].map((id) => userById.get(id)?.fullName || userById.get(id)?.emailId || id);
    });
    return names;
  }, [recipients, userById]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-gray-500">
        <Loader2 size={18} className="animate-spin" /> Loading composer...
      </div>
    );
  }

  return (
    <div
      className="flex min-h-full flex-col"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer?.types || []).includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        // Drops handled by the editor or the attachment box are already prevented.
        if (e.defaultPrevented || !e.dataTransfer?.files?.length) return;
        e.preventDefault();
        if (!busy) addDroppedFiles(e.dataTransfer.files);
      }}
    >
      <div className="grid flex-1 grid-cols-1 gap-4 pb-4 xl:grid-cols-12">
        {/* ---------------- left: subject and message ---------------- */}
        <div className="min-w-0 space-y-4 xl:col-span-7 2xl:col-span-8">
          <Section
            icon={Mail}
            title="Email information"
            subtitle={draftId ? `Editing draft #${draftId}` : "Choose a template or start from a blank email"}
            right={
              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                <RotateCcw size={13} /> New email
              </button>
            }
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-medium text-gray-600">Email template</label>
                <Select
                  options={templateOptions}
                  value={templateOptions.find((o) => o.value === templateId) || null}
                  onChange={handleTemplateChange}
                  isClearable
                  placeholder="Select a template (optional)"
                  formatOptionLabel={(o) => (
                    <div className="flex items-center justify-between gap-2">
                      <span>{o.label}</span>
                      <span className="text-xs text-gray-400">{o.category}</span>
                    </div>
                  )}
                  styles={fieldSelectStyles}
                  menuPortalTarget={document.body}
                  isDisabled={busy}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Priority</label>
                <Select
                  options={PRIORITY_OPTIONS}
                  value={PRIORITY_OPTIONS.find((o) => o.value === priority)}
                  onChange={(o) => setPriority(o?.value || "Normal")}
                  isSearchable={false}
                  styles={fieldSelectStyles}
                  menuPortalTarget={document.body}
                  isDisabled={busy}
                />
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  Subject <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={subject}
                  maxLength={500}
                  onChange={(e) => setSubject(e.target.value)}
                  disabled={busy}
                  placeholder="Email subject"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {placeholders.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/30 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                  <Braces size={14} className="text-amber-600" /> Placeholder values
                  <span className="font-normal text-gray-500">- replace the {"{{placeholders}}"} before sending</span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                  {placeholders.map((name) => (
                    <div key={name}>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        {name} <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={placeholderValues[name] ?? ""}
                        onChange={(e) => setPlaceholderValues((v) => ({ ...v, [name]: e.target.value }))}
                        disabled={busy}
                        className={`h-9 w-full rounded-lg border px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 ${
                          String(placeholderValues[name] ?? "").trim() ? "border-gray-200 bg-white" : "border-amber-300 bg-amber-50/40"
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Section>

          <Section icon={FileText} title="Message" subtitle="Use {{Name}} for values you fill in above, e.g. {{MaintenanceDate}}.">
            <EmailRichTextEditor
              value={editorInitial}
              resetKey={editorKey}
              onChange={handleBodyChange}
              getSignatureHtml={getSignatureHtml}
              onEditSignature={openSignatureEditor}
              onFilesDropped={(files) => !busy && addDroppedFiles(files)}
              onError={(msg) => showMessage(msg, MESSAGE_TYPES.ERROR)}
              maxImageBytes={access?.maxFileSizeBytes}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-gray-400">Files dropped here (Excel, Word, PDF) are added as attachments.</span>
              <button type="button" onClick={openSignatureEditor} className="text-xs text-blue-600 hover:underline">
                Edit my signature
              </button>
            </div>
          </Section>
        </div>

        {/* ---------------- right: recipients and attachments ---------------- */}
        <div className="min-w-0 space-y-4 xl:col-span-5 2xl:col-span-4">
          <Section
            icon={Users}
            title="Recipients"
            subtitle={
              restricted
                ? "You can email users of your own departments."
                : "CRM users (work email). One section per person."
            }
            right={
              <span className="whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                Total {totalRecipients}
              </span>
            }
          >
            {nonActiveSelected > 0 && (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {nonActiveSelected} selected user{nonActiveSelected === 1 ? " is" : "s are"} not Active (Inactive or Suspended).
              </div>
            )}
            <div className="space-y-3">
              {RECIPIENT_TYPES.map((type) => (
                <EmailRecipientSelector
                  key={type}
                  type={type}
                  users={users}
                  lookups={lookups}
                  selectedIds={recipients[type]}
                  addressCount={counts[type]}
                  assignmentByUser={assignmentByUser}
                  onChange={setSection}
                  onMove={moveRecipient}
                  onBrowse={setPickerTarget}
                  onInfo={(msg) => showMessage(msg, MESSAGE_TYPES.INFO)}
                  disabled={busy}
                />
              ))}
            </div>
          </Section>

          <Section icon={Paperclip} title="Attachments" subtitle="Files sent with the email">
            <EmailAttachment
              ref={attachmentsRef}
              token={token}
              access={access}
              attachments={attachments}
              onAttachmentsChange={setAttachments}
              onError={(msg) => showMessage(msg, MESSAGE_TYPES.ERROR)}
              disabled={busy}
            />
          </Section>
        </div>
      </div>

      {/* ---------------- fixed action footer ---------------- */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            To {counts.TO} · CC {counts.CC} · BCC {counts.BCC} · {uploadedAttachments.length} attachment
            {uploadedAttachments.length === 1 ? "" : "s"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePreview}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <Eye size={16} /> Preview email
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {savingDraft ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save as draft
            </button>
            <button
              type="button"
              onClick={handleSendClick}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send size={16} /> Send email
            </button>
          </div>
        </div>
      </div>

      <EmailPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        subject={resolvePlaceholders(subject, placeholderValues, false)}
        bodyHtml={previewHtml}
        senderLabel="Girikand CRM (system mailbox)"
        priority={priority}
        recipients={recipientNames}
        attachments={uploadedAttachments}
        unresolvedPlaceholders={missingPlaceholders}
      />

      <EmailUserPickerDialog
        open={Boolean(pickerTarget)}
        onClose={() => setPickerTarget(null)}
        users={users}
        lookups={lookups}
        assignmentByUser={assignmentByUser}
        initialTarget={pickerTarget || "TO"}
        onAdd={addUsersToSection}
      />

      <SendEmailConfirmation
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSend}
        sending={sending}
        subject={resolvePlaceholders(subject, placeholderValues, false)}
        toCount={counts.TO}
        ccCount={counts.CC}
        bccCount={counts.BCC}
        attachmentCount={uploadedAttachments.length}
        priority={priority}
        isLargeList={isLargeList}
        includesAllUsers={includesAllUsers}
      />

      <MessageBox
        show={Boolean(pendingTemplate)}
        type={MESSAGE_TYPES.QUESTION}
        message="Replace the current subject and message with this template? Recipients and attachments are kept."
        onClose={() => setPendingTemplate(null)}
        onConfirm={() => {
          const template = pendingTemplate;
          setPendingTemplate(null);
          applyTemplate(template);
        }}
        confirmMode
      />

      <MessageBox
        show={resetConfirmOpen}
        type={MESSAGE_TYPES.QUESTION}
        message="Start a new email? Unsaved changes in this email will be lost."
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          setResetConfirmOpen(false);
          resetComposer();
        }}
        confirmMode
      />

      <Dialog open={signatureOpen} onClose={() => setSignatureOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle className="!pb-1 text-base font-semibold">My email signature</DialogTitle>
        <DialogContent>
          <p className="mb-2 text-xs text-gray-500">Inserted with the Signature button in the editor. Saved on this computer.</p>
          <textarea
            value={signatureText}
            onChange={(e) => setSignatureText(e.target.value)}
            rows={5}
            className="w-full rounded-lg border border-gray-200 p-2 text-sm outline-none focus:border-blue-500"
          />
        </DialogContent>
        <DialogActions className="!px-6 !pb-4">
          <button type="button" onClick={() => setSignatureOpen(false)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              localStorage.setItem(signatureStorageKey(userId), signatureText);
              setSignatureOpen(false);
            }}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700"
          >
            Save signature
          </button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default SendEmail;
