// Release V8 · Custom reminders (2026-12-24): the floating "Reminder" button of the lead form and its panel,
// where users add, edit and delete their own reminders. Always on screen, wherever the form is scrolled.
// The panel shows one thing at a time: the list, or (after "Add reminder" or a pencil) the form.
// A click anywhere outside slides it away; something half typed is kept for the next opening (X and Cancel drop it).
// In a lead form it is about that lead only; everything else is reached from the sidebar.
// Shown only with the permission Reminders.ManageCustom (Admin > Permission Mapping).
// With `standalone` (mounted once by the sidebar) there is no button and no lead: openMyReminders() opens the panel
// on any page, with all of the user's reminders.
// Birthday and Anniversary (types with a contactDateField) need a contact and take the date saved in Phone Book.
// A new lead has no ID yet: its reminders are held here and the form calls saveHeldReminders(leadId) after saving.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Eye, Pencil, Plus, Trash2, X } from "lucide-react";
import MessageBox from "../MessageBox";
import { MESSAGE_TYPES } from "../Constants";
import { useMessageBox } from "../Notification";
import {
  OPEN_REMINDERS_EVENT, REMINDERS_CHANGED_EVENT, addMyCustomReminders, contactDateLine, daysBetween, deleteMyCustomReminder, formatReminderDate, getActiveReminderTypes,
  getMyCustomReminderAccess, getMyOpenCustomReminders, openReminderLead, reminderLine, todayText, updateMyCustomReminder,
} from "./customReminderApi";
import LeadContactPicker from "./LeadContactPicker";
import ContactDateFields, { daysText, useContactDate } from "./ContactDateFields";
import "./Reminders.css";

const MAX_MESSAGE = 200; // with the fixed line of a birthday or anniversary
const SLIDE_MS = 200; // as lr-out in Reminders.css
const EMPTY_FORM = { editing: null, reminderTypeId: "", reminderDate: "", message: "", target: null, search: "", ownDate: false };

/** A reminder is about one lead (enquiry) or about the contact as a whole. */
const leadLabel = (r) => {
  const person = [r.leadName, r.leadMobile].filter(Boolean).join(" · ") || r.leadId;
  return r.enquiryId ? `Lead: ${person}${r.enquiryCategoryName ? ` (${r.enquiryCategoryName})` : ""}` : `Contact: ${person}`;
};

const LeadReminderButton = forwardRef(function LeadReminderButton({ leadId, enquiryCategoryId, enquiryId, token, standalone = false }, ref) {
  const { showMessage: showAppMessage } = useMessageBox();
  const lastMessageRef = useRef("");
  const showMessage = (text, type) => { lastMessageRef.current = text; showAppMessage(text, type); };
  const [canManage, setCanManage] = useState(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false); // sliding away
  const closeTimer = useRef(null);
  const panelRef = useRef(null);
  const outsideClickRef = useRef(null); // the current render's handler
  const hasDraftRef = useRef(false);
  const [types, setTypes] = useState([]);
  const [saved, setSaved] = useState([]);
  const [held, setHeld] = useState([]); // of a lead that is not saved yet
  const [showForm, setShowForm] = useState(false); // false: the list
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [alreadyAutomatic, setAlreadyAutomatic] = useState(""); // the question before saving, when the job reminds that day too
  const nextHeldId = useRef(1);
  const triggerRef = useRef(null);
  const openerRef = useRef(null); // standalone: gets the focus back on closing
  const typeRef = useRef(null);
  const addRef = useRef(null);
  const currentLeadId = Number(leadId) > 0 ? Number(leadId) : null;
  const formType = types.find((t) => t.id === Number(form.reminderTypeId));
  const formLeadId = form.editing ? form.editing.leadId : standalone ? form.target?.leadId : currentLeadId;
  const contactDate = useContactDate(token, formLeadId, showForm ? formType?.contactDateField : null);
  const nextDate = contactDate?.row?.nextDate;
  // What the reminder will say on the day it shows, before the user's own words
  const fixedLine = nextDate && form.reminderDate
    ? contactDateLine({ contactDateField: formType.contactDateField, contactName: contactDate.row.contactName, eventDate: nextDate }, form.reminderDate) : "";
  const maxOwnText = Math.max(0, MAX_MESSAGE - (fixedLine ? fixedLine.length + 1 : 0));

  /** With a reminder: change it. Without: a new one. */
  const openForm = (row = null) => {
    setForm(row ? { editing: row, reminderTypeId: String(row.reminderTypeId), reminderDate: row.reminderDate, message: row.message, target: null, search: "", ownDate: false } : EMPTY_FORM);
    setErrors({});
    setStatus("");
    setShowForm(true);
  };
  const showList = (message = "") => { setShowForm(false); setStatus(message); };
  const openPanelNow = () => { clearTimeout(closeTimer.current); setClosing(false); setOpen(true); };
  const slideAway = (keepDraft) => {
    clearTimeout(closeTimer.current);
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
      if (!keepDraft) showList();
    }, SLIDE_MS);
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open || closing) return undefined;
    const onPointerDown = (event) => outsideClickRef.current?.(event);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, closing]);

  const reload = useCallback(async () => setSaved((await getMyOpenCustomReminders(token)) || []), [token]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    (async () => {
      try {
        const access = await getMyCustomReminderAccess(token);
        if (!active || !access?.canManage) return;
        const [typeList, reminders] = await Promise.all([getActiveReminderTypes(token), getMyOpenCustomReminders(token)]);
        if (!active) return;
        setTypes(typeList || []);
        setSaved(reminders || []);
        setCanManage(true);
      } catch (error) {
        console.error("Reminders are not available", error); // the lead form works without them
      }
    })();
    return () => { active = false; };
  }, [token]);

  // The list follows every change, made here or anywhere else (sidebar Snooze / OK, another open form)
  useEffect(() => {
    if (!canManage) return undefined;
    const refresh = () => reload().catch((error) => console.error("Reminder list not refreshed", error));
    window.addEventListener(REMINDERS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(REMINDERS_CHANGED_EVENT, refresh);
  }, [canManage, reload]);

  useEffect(() => {
    if (!standalone || !canManage) return undefined;
    const openPanel = async (event) => {
      openerRef.current = document.activeElement;
      if (!hasDraftRef.current) setShowForm(false);
      setStatus("");
      openPanelNow();
      try {
        const rows = (await getMyOpenCustomReminders(token)) || [];
        setSaved(rows);
        const row = rows.find((r) => r.id === event.detail?.reminderId);
        if (row) openForm(row);
      } catch (error) {
        showMessage(error.message, MESSAGE_TYPES.ERROR);
      }
    };
    window.addEventListener(OPEN_REMINDERS_EVENT, openPanel);
    return () => window.removeEventListener(OPEN_REMINDERS_EVENT, openPanel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standalone, canManage, token]);

  useImperativeHandle(ref, () => ({
    /** Saves the held reminders for the new lead. Never throws: returns "" or the problem to show. */
    saveHeldReminders: async (newLeadId) => {
      if (held.length === 0) return "";
      try {
        if (!(Number(newLeadId) > 0)) throw new Error("The new lead's ID was not returned.");
        await addMyCustomReminders(
          held.map(({ reminderTypeId, reminderDate, message }) => ({ reminderTypeId, reminderDate, message, leadId: Number(newLeadId), linkToNewestEnquiry: true })),
          token
        );
        setHeld([]);
        return "";
      } catch (error) {
        return error.message;
      }
    },
  }), [held, token]);

  useEffect(() => {
    if (open) (showForm ? typeRef : addRef).current?.focus();
  }, [open, showForm]);

  if (!canManage) return null;

  const typeName = (id) => types.find((t) => t.id === Number(id))?.name || "";
  const heldRows = held.map((r) => ({ ...r, isHeld: true, reminderTypeName: typeName(r.reminderTypeId) }));
  const rows = standalone ? saved : [...heldRows, ...(currentLeadId ? saved.filter((r) => r.leadId === currentLeadId) : [])];
  const today = todayText();
  const editing = form.editing;
  // A reminder keeps its type even when that type was switched off in Master Settings since
  const typeOptions = editing && !types.some((t) => t.id === editing.reminderTypeId)
    ? [...types, { id: editing.reminderTypeId, name: editing.reminderTypeName }]
    : types;
  const willBeHeld = !standalone && !currentLeadId;
  // Birthday and Anniversary need a saved contact
  const hasContact = editing ? !!editing.leadId : !willBeHeld;
  const shownTypes = typeOptions.filter((t) => hasContact || !t.contactDateField || t.id === editing?.reminderTypeId);

  hasDraftRef.current = showForm && (editing
    ? form.reminderTypeId !== String(editing.reminderTypeId) || form.reminderDate !== editing.reminderDate || form.message !== editing.message
    : !!(form.reminderTypeId || form.reminderDate || form.message.trim() || form.search.trim() || form.target));
  outsideClickRef.current = (event) => {
    if (busy || toDelete || alreadyAutomatic || panelRef.current?.contains(event.target)) return;
    // The app's message box about this panel lies over the page: its OK is not a click elsewhere
    const overlay = event.target.closest?.(".fixed.inset-0");
    if (lastMessageRef.current && overlay?.textContent.includes(lastMessageRef.current)) return;
    slideAway(hasDraftRef.current);
  };

  const changeType = (value) => {
    const next = types.find((t) => t.id === Number(value));
    // The day chosen belongs to that contact date, so it does not carry over
    if (next?.contactDateField !== formType?.contactDateField) change("reminderDate", "");
    setForm((prev) => ({ ...prev, ownDate: false }));
    change("reminderTypeId", value);
  };
  const change = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };
  const close = () => { slideAway(false); (standalone ? openerRef : triggerRef).current?.focus?.(); };

  const save = async (automaticAccepted = false) => {
    const message = form.message.trim();
    const found = {};
    if (!form.reminderTypeId) found.reminderTypeId = "Select the type";
    if (!form.reminderDate) found.reminderDate = "Select the date";
    else if (form.reminderDate < today && form.reminderDate !== editing?.reminderDate) found.reminderDate = "Date must be today or later";
    if (!message && !formType?.contactDateField) found.message = "Enter a short message";
    if (message.length > maxOwnText) found.message = `Shorten the message to ${maxOwnText} characters`;
    // Typed but not picked: saving would silently drop it
    if (standalone && !editing && !form.target && form.search.trim()) found.target = "Pick one from the list, or clear this box";
    if (formType?.contactDateField) {
      if (standalone && !editing && !form.target) found.target = "Select the lead or contact";
      else if (!nextDate) return; // the form already says why
      else if (form.reminderDate > nextDate && form.reminderDate !== editing?.reminderDate) found.reminderDate = `Choose a date up to ${formatReminderDate(nextDate)}`;
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || busy) return;

    const daysBefore = nextDate ? daysBetween(form.reminderDate, nextDate) : null;
    const isNewDay = !editing || editing.reminderDate !== form.reminderDate || editing.reminderTypeId !== formType?.id;
    if (!automaticAccepted && isNewDay && contactDate?.row?.automaticDaysBefore?.includes(daysBefore)) {
      setAlreadyAutomatic(`An automatic reminder will already come ${daysText(daysBefore)}, on ${formatReminderDate(form.reminderDate)}.\nDo you still want to add this one?`);
      return;
    }

    const values = { reminderTypeId: Number(form.reminderTypeId), reminderDate: form.reminderDate, message };
    if (willBeHeld) {
      setHeld((prev) => editing
        ? prev.map((r) => (r.id === editing.id ? { ...r, ...values } : r))
        : [...prev, { ...values, id: `held-${nextHeldId.current++}` }]);
      showList("Added. It will be saved when you generate the lead.");
      return;
    }

    setBusy(true);
    try {
      if (editing && !editing.isHeld) {
        await updateMyCustomReminder(editing.id, values, token);
      } else {
        // the open enquiry is stored too, so the eye in the sidebar opens exactly this one
        const about = standalone ? form.target : { leadId: currentLeadId, enquiryCategoryId, enquiryId };
        const enquiry = about?.enquiryCategoryId && about?.enquiryId ? { enquiryCategoryId: about.enquiryCategoryId, enquiryId: about.enquiryId } : {};
        await addMyCustomReminders([{ ...values, leadId: about?.leadId ?? null, ...enquiry }], token);
        if (editing) setHeld((prev) => prev.filter((r) => r.id !== editing.id));
      }
      showList(editing ? "Reminder updated." : "Reminder saved.");
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
      setBusy(false);
      return;
    }
    setBusy(false);
  };

  const confirmDelete = async () => {
    const row = toDelete;
    setToDelete(null);
    if (row.isHeld) {
      setHeld((prev) => prev.filter((r) => r.id !== row.id));
      setStatus("Reminder removed.");
      return;
    }
    setBusy(true);
    try {
      await deleteMyCustomReminder(row.id, token);
      setStatus("Reminder deleted.");
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
    }
    setBusy(false);
  };

  const picker = standalone && !editing && (
    <LeadContactPicker token={token} value={form.target} search={form.search} error={errors.target} required={!!formType?.contactDateField}
      onSelect={(target) => {
        // Another contact has another date
        setForm((prev) => ({ ...prev, target, search: "", ...(formType?.contactDateField ? { reminderDate: "", ownDate: false } : {}) }));
        setErrors((prev) => ({ ...prev, target: undefined }));
      }}
      onSearch={(search) => { setForm((prev) => ({ ...prev, search })); setErrors((prev) => ({ ...prev, target: undefined })); }} />
  );

  const content = (
    <>
      {!open && !standalone && (
        <button type="button" ref={triggerRef} className="lr-trigger" onClick={openPanelNow}
          aria-label={`Reminders, ${rows.length} for this lead`}>
          <Bell size={20} className="rem-bell" aria-hidden="true" />
          <span className="lr-trigger-text">Reminder</span>
          {rows.length > 0 && <span className="lr-count">{rows.length}</span>}
        </button>
      )}

      {open && (
        <section ref={panelRef} className={`lr-panel${standalone ? " is-standalone" : ""}${closing ? " is-closing" : ""}`} role="dialog" aria-label="Reminders"
          onKeyDown={(e) => { if (e.key === "Escape" && !toDelete && !alreadyAutomatic) { e.stopPropagation(); if (showForm) showList(); else close(); } }}>
          <header className="lr-head">
            <h3>
              {!showForm && <Bell size={20} className="rem-bell" aria-hidden="true" />}
              {!showForm ? `Reminders${rows.length > 0 ? ` (${rows.length})` : ""}` : editing ? "Edit reminder" : "New reminder"}
            </h3>
            <button type="button" className="lr-icon" onClick={close} aria-label="Close reminders"><X size={20} /></button>
          </header>

          {showForm ? (
          <div className="lr-form">
            {standalone && editing?.leadId && <div className="lr-lead">{leadLabel(editing)}</div>}
            <div className={formType?.contactDateField ? undefined : "lr-pair"}>
              <label>
                Type
                <select ref={typeRef} value={form.reminderTypeId} onChange={(e) => changeType(e.target.value)} aria-invalid={!!errors.reminderTypeId}>
                  <option value="">Select type</option>
                  {shownTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                {errors.reminderTypeId && <span className="lr-error">{errors.reminderTypeId}</span>}
              </label>
              {!formType?.contactDateField && (
                <label>
                  Date
                  <input type="date" min={todayText()} value={form.reminderDate} onChange={(e) => change("reminderDate", e.target.value)} aria-invalid={!!errors.reminderDate} />
                  {errors.reminderDate && <span className="lr-error">{errors.reminderDate}</span>}
                </label>
              )}
            </div>
            {formType?.contactDateField && picker}
            {formType?.contactDateField && formLeadId && (
              <ContactDateFields typeName={formType.name} contactDate={contactDate} reminderDate={form.reminderDate} ownDate={form.ownDate} error={errors.reminderDate}
                onChange={(values) => { setForm((prev) => ({ ...prev, ...values })); setErrors((prev) => ({ ...prev, reminderDate: undefined })); }} />
            )}
            {fixedLine && <p className="lr-fixed"><small>The reminder will say</small>{fixedLine}</p>}
            <label>
              {formType?.contactDateField ? "Your message (optional)" : "Short message"}
              <textarea rows={2} maxLength={maxOwnText} value={form.message} onChange={(e) => change("message", e.target.value)} aria-invalid={!!errors.message} />
              <small className="lr-left">{Math.max(0, maxOwnText - form.message.length)} characters left</small>
              {errors.message && <span className="lr-error">{errors.message}</span>}
            </label>
            {!formType?.contactDateField && picker}
            {willBeHeld && <p className="lr-note">Will be saved when you generate the lead. Birthday and anniversary reminders can be added after that.</p>}
            <div className="lr-actions">
              <button type="button" className="lr-save" onClick={() => save()} disabled={busy}>
                {busy ? "Saving..." : "Save"}
              </button>
              <button type="button" className="lr-cancel" onClick={() => showList()} disabled={busy}>Cancel</button>
            </div>
          </div>
          ) : (
          <>
          <div className="lr-top">
            <button type="button" ref={addRef} className="lr-add" onClick={() => openForm()} disabled={busy}>
              <Plus size={18} aria-hidden="true" /> Add reminder
            </button>
            <span className="lr-status" role="status">{status}</span>
          </div>

          <ul className="lr-list">
            {rows.length === 0 && <li className="lr-empty">{standalone ? "You have no reminders." : "No reminders for this lead yet."}</li>}
            {rows.map((r) => (
              <li key={r.id} className={r.reminderDate === today ? "is-today" : r.reminderDate < today ? "is-overdue" : ""}>
                <div className="lr-row-main">
                  <div className="lr-row-top">
                    <strong>{r.reminderTypeName}</strong>
                    <span className="lr-when">
                      {r.reminderDate !== today && formatReminderDate(r.reminderDate)}
                      {r.reminderDate === today && <b>Today</b>}
                      {r.reminderDate < today && <b>Overdue</b>}
                    </span>
                  </div>
                  {standalone && r.leadId && <div className="lr-lead">{leadLabel(r)}</div>}
                  {reminderLine(r) && <p className="lr-line">{reminderLine(r)}</p>}
                  {r.message && <p>{r.message}</p>}
                  {r.isHeld && <small>Not saved yet</small>}
                  {r.createdAt && <small className="lr-created">Created {formatReminderDate(r.createdAt.slice(0, 10))}</small>}
                </div>
                {standalone && r.leadId && (
                  <button type="button" className="lr-icon" title={r.enquiryId ? "Open lead" : "Open contact"} disabled={busy}
                    onClick={() => { slideAway(false); openReminderLead({ ...r, isCustom: true, customId: r.id }); }}
                    aria-label={`Open ${leadLabel(r)}`}><Eye size={16} /></button>
                )}
                <button type="button" className="lr-icon" onClick={() => openForm(r)} disabled={busy} aria-label={`Edit reminder: ${r.message || reminderLine(r)}`}><Pencil size={16} /></button>
                <button type="button" className="lr-icon lr-delete" onClick={() => setToDelete(r)} disabled={busy} aria-label={`Delete reminder: ${r.message || reminderLine(r)}`}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
          </>
          )}
        </section>
      )}

      <MessageBox show={!!toDelete} type={MESSAGE_TYPES.QUESTION} confirmMode
        message={`Delete this reminder?\n${toDelete ? toDelete.message || reminderLine(toDelete) : ""}`}
        onConfirm={confirmDelete} onClose={() => setToDelete(null)} />
      <MessageBox show={!!alreadyAutomatic} type={MESSAGE_TYPES.QUESTION} confirmMode message={alreadyAutomatic}
        onConfirm={() => { setAlreadyAutomatic(""); save(true); }} onClose={() => setAlreadyAutomatic("")} />
    </>
  );
  // Outside the sidebar, which has its own stacking order and is hidden on phones
  return standalone ? createPortal(content, document.body) : content;
});

export default LeadReminderButton;
