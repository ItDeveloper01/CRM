// Release V8 · Call Outreach (2026-12-17): "My calls", for staff with the MakeCalls permission.
// Tabs: To call / Call back / Done. "Log call" records how each call went (LogCallDialog);
// "Create lead" opens the normal lead form with the contact's country code + mobile filled in.
// A lead the caller saves for that number closes the contact as "Lead created" by itself
// (the API links it when this page loads).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, PhoneCall, Plane, Plus, RefreshCw, X } from "lucide-react";
import LogCallDialog from "./LogCallDialog";
import CallHistory from "./CallHistory";
import WaitOverlay from "./WaitOverlay";
import TravelsDialog from "./TravelsDialog";
import WhatsAppButton from "../WhatsApp/WhatsAppButton";
import { useGetSessionUser } from "../SessionContext";
import { getCallOutcomeLookups, getMyAssignedCalls, markLeadFormOpenedForCall } from "../api/callOutreachApi";
import { formatPhone } from "./callOutreachHelpers";
import {
  CONTACT_TYPES,
  LEAD_FORM_ROUTE,
  MY_CALL_TABS,
  STATES,
  isPast,
  isoDay,
  leadFormState,
  shortDay,
  tabOf,
  attemptsText,
} from "./callOutreachWork";
import "./CallOutreach.css";
import ManagerNote from "./ManagerNote";

/** Attempts (they were reached) and the could-not-reach count against the manager's limit. */
function AttemptsCell({ row }) {
  const text = attemptsText(row);
  return (
    <td className="co-nowrap" data-label="Attempts">
      <span className={text.warnMain ? "co-warn-text" : undefined}>{text.main}</span>
      <div className={`co-sub${text.warn ? " co-warn-text" : ""}`}>{text.sub}</div>
    </td>
  );
}

export default function MyCalls() {
  const { user } = useGetSessionUser();
  const token = user?.token;
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [lookups, setLookups] = useState(null);
  const [tab, setTab] = useState("todo");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [logging, setLogging] = useState(null);
  const [travelsFor, setTravelsFor] = useState(null);
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    Promise.all([getMyAssignedCalls(token, controller.signal), lookups ? Promise.resolve(lookups) : getCallOutcomeLookups(token, controller.signal)])
      .then(([calls, lists]) => {
        setData(calls);
        setLookups(lists);
        const notes = [];
        if (calls.leadsLinked) notes.push(`${calls.leadsLinked} lead${calls.leadsLinked === 1 ? "" : "s"} you created ${calls.leadsLinked === 1 ? "is" : "are"} now linked to ${calls.leadsLinked === 1 ? "its call" : "their calls"}.`);
        if (calls.newlyGiven) notes.push(`${calls.newlyGiven} new contact${calls.newlyGiven === 1 ? "" : "s"} added to your list.`);
        if (notes.length) setMessage(notes.join(" "));
      })
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
    // lookups are loaded once; reloading the list must not reload them
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, reloadKey]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const counts = useMemo(() => {
    const result = { todo: 0, callback: 0, done: 0 };
    rows.forEach((row) => { result[tabOf(row)] += 1; });
    return result;
  }, [rows]);
  const shown = rows.filter((row) => tabOf(row) === tab);
  const today = isoDay();
  const openRows = rows.filter((row) => tabOf(row) !== "done");
  const limits = [...new Set(openRows.map((row) => row.maxTries ?? 0))];
  const attemptLimits = [...new Set(openRows.map((row) => row.maxAttempts ?? 0))];

  // Only an enquiry saved after this counts as the contact's lead, so note the time first
  const openLeadForm = useCallback(async (row) => {
    try {
      await markLeadFormOpenedForCall(row.assignmentId, token);
    } catch (markError) {
      setMessage(markError.message);
      return;
    }
    navigate(LEAD_FORM_ROUTE, { state: leadFormState(row, lookups?.enquirySourceId) });
  }, [navigate, lookups, token]);

  const onSaved = (result) => {
    setLogging(null);
    setMessage(result?.message || "Saved.");
    setReloadKey((key) => key + 1);
  };

  if (!token) {
    return (
      <div className="call-outreach">
        <div className="co-shell"><p className="co-message">Please log in again to open My calls.</p></div>
      </div>
    );
  }

  return (
    <div className="call-outreach">
      <div className="co-shell">
        <header className="co-header co-header-row">
          <div className="co-heading">
            <span className="co-brand-icon" aria-hidden="true"><PhoneCall size={20} /></span>
            <div>
              <h1>My calls</h1>
              <p>Call each person, then press <strong>Log call</strong> and write what they said. <strong>Create lead</strong> opens the lead form with their number filled in.</p>
            </div>
          </div>
          <div className="co-header-side">
            {limits.length === 1 ? (
              <span className="co-info-box">
                Could not reach: closes after <strong>{limits[0] ? `${limits[0]} tries` : "no limit"}</strong>
                {attemptLimits.length === 1 ? <> · Call attempts (interested, call back, not interested): <strong>{attemptLimits[0] ? `${attemptLimits[0]}` : "no limit"}</strong></> : null}
                {" "}(set by your manager)
              </span>
            ) : null}
            <button type="button" className="co-button-secondary" onClick={() => setReloadKey((key) => key + 1)} disabled={isLoading}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </header>

        <nav className="co-tabs" role="tablist" aria-label="Calls">
          {MY_CALL_TABS.map((item) => (
            <button key={item.value} type="button" role="tab" aria-selected={tab === item.value}
              className={`co-tab${tab === item.value ? " is-active" : ""}`} onClick={() => setTab(item.value)}>
              {item.label} <span className="co-tab-count">{data ? counts[item.value] : "–"}</span>
            </button>
          ))}
        </nav>

        {message ? (
          <div className="co-success" role="status">
            <span>{message}</span>
            <button type="button" onClick={() => setMessage("")} aria-label="Dismiss"><X size={16} /></button>
          </div>
        ) : null}
        {error ? <div className="co-error" role="alert">{error}</div> : null}

        <div className="co-table-box">
          {tab !== "done" ? (
            <table className="co-table co-card-table">
              <thead>
                <tr>
                  <th scope="col" className="co-serial">#</th>
                  <th scope="col" style={{ width: "15%" }}>Contact</th>
                  <th scope="col" style={{ width: "8%" }}>Type</th>
                  <th scope="col" style={{ width: "18%" }}>What they said</th>
                  <th scope="col" style={{ width: "10%" }}>Attempts</th>
                  <th scope="col" style={{ width: "9%" }}>{tab === "callback" ? "Call back on" : "Call by"}</th>
                  <th scope="col" style={{ width: "12%" }}>Manager's note</th>
                  <th scope="col" style={{ width: "8%" }}>Message</th>
                  <th scope="col" style={{ width: "9%" }}>Travels</th>
                  <th scope="col" style={{ width: "15%" }}><span className="co-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row, index) => {
                  const due = tab === "callback" ? row.callbackOn : row.dueOn;
                  const late = due && (tab === "callback" ? String(due).slice(0, 10) <= today : isPast(due, today));
                  const type = CONTACT_TYPES[row.contactType] || CONTACT_TYPES.never;
                  return (
                    <tr key={row.assignmentId}>
                      <td className="co-serial co-card-serial">{index + 1}.</td>
                      <td className="co-card-main">
                        <div className="co-name">{row.name || "(no name)"}</div>
                        <div className="co-sub">{[formatPhone(row.mobileCountryCode, row.mobileNo), row.city].filter(Boolean).join(" · ")}</div>
                        {row.outcome === "Interested" ? (
                          <div className="co-pending-lead" title="Press Create lead and save the form">Lead not saved yet</div>
                        ) : null}
                      </td>
                      <td data-label="Type"><span className={`co-pill co-pill-${type.tone}`}>{type.label}</span></td>
                      <td className="co-card-wide" data-label="What they said"><CallHistory history={row.history} fallback={row.lastReply} shown={2} /></td>
                      <AttemptsCell row={row} />
                      <td data-label={tab === "callback" ? "Call back on" : "Call by"} className={late ? "co-warn-text" : undefined}>
                        {due ? shortDay(due, today) : <span className="co-sub">No date</span>}
                        {late && tab !== "callback" ? <div className="co-sub co-warn-text">overdue</div> : null}
                      </td>
                      <td className="co-note-cell" data-label="Manager's note"><ManagerNote note={row.note} /></td>
                      <td className="co-card-tools" data-label="Message"><ContactChannels row={row} token={token} /></td>
                      <td className="co-card-tools" data-label="Travels">
                        {row.contactType !== "never" ? (
                          <button type="button" className="co-link-button" onClick={() => setTravelsFor(row)}>
                            <Plane size={14} aria-hidden="true" /> View travels
                          </button>
                        ) : <span className="co-muted">—</span>}
                      </td>
                      <td className="co-actions co-actions-right co-card-actions">
                        <button type="button" className="co-button-outline" onClick={() => openLeadForm(row)}>
                          <Plus size={13} /> Create lead
                        </button>
                        <button type="button" className="co-button-primary" onClick={() => setLogging(row)}>
                          <PhoneCall size={13} /> Log call
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="co-table co-card-table">
              <thead>
                <tr>
                  <th scope="col" className="co-serial">#</th>
                  <th scope="col" style={{ width: "16%" }}>Contact</th>
                  <th scope="col" style={{ width: "13%" }}>Result</th>
                  <th scope="col" style={{ width: "11%" }}>Attempts</th>
                  <th scope="col" style={{ width: "8%" }}>Call by</th>
                  <th scope="col" style={{ width: "12%" }}>Manager's note</th>
                  <th scope="col" style={{ width: "16%" }}>What they said</th>
                  <th scope="col" style={{ width: "8%" }}>Message</th>
                  <th scope="col" style={{ width: "8%" }}>Travels</th>
                  <th scope="col" style={{ width: "12%" }}>Lead</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row, index) => {
                  const state = STATES[row.state] || STATES.no;
                  const why = [row.reason, row.competitor].filter(Boolean).join(" · ");
                  return (
                    <tr key={row.assignmentId}>
                      <td className="co-serial co-card-serial">{index + 1}.</td>
                      <td className="co-card-main">
                        <div className="co-name">{row.name || "(no name)"}</div>
                        <div className="co-sub">{formatPhone(row.mobileCountryCode, row.mobileNo)} · {shortDay(row.closedAt, today)}</div>
                      </td>
                      <td data-label="Result">
                        <span className={`co-pill co-pill-${state.tone}`}>{state.label}</span>
                        {why ? <div className="co-sub co-why">{why}</div> : null}
                      </td>
                      <AttemptsCell row={row} />
                      <td className="co-nowrap" data-label="Call by">{row.dueOn ? shortDay(row.dueOn, today) : <span className="co-sub">Not set</span>}</td>
                      <td className="co-note-cell" data-label="Manager's note"><ManagerNote note={row.note} /></td>
                      <td className="co-card-wide" data-label="What they said"><CallHistory history={row.history} fallback={row.lastReply} /></td>
                      <td className="co-card-tools" data-label="Message"><ContactChannels row={row} token={token} /></td>
                      <td className="co-card-tools" data-label="Travels">
                        {row.contactType !== "never" ? (
                          <button type="button" className="co-link-button" onClick={() => setTravelsFor(row)}>
                            <Plane size={14} aria-hidden="true" /> View travels
                          </button>
                        ) : <span className="co-muted">—</span>}
                      </td>
                      <td className="co-card-wide" data-label="Lead">
                        {row.resultLeadId ? (
                          <span className="co-name">{row.resultCategory} · #{row.resultEnquiryId || row.resultLeadId}</span>
                        ) : (
                          <button type="button" className="co-button-outline co-button-small" onClick={() => openLeadForm(row)}>
                            <Plus size={14} /> Create lead
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {data && shown.length === 0 ? (
            <p className="co-empty">
              {tab === "todo" ? "Nothing to call right now." : tab === "callback" ? "No one asked you to call back." : "No calls finished in the last 60 days."}
            </p>
          ) : null}
          <WaitOverlay visible={isLoading} label="Loading your calls..." />
        </div>
      </div>

      {logging ? (
        <LogCallDialog token={token} row={logging} lookups={lookups}
          onClose={() => setLogging(null)} onSaved={onSaved} onOpenLeadForm={openLeadForm} />
      ) : null}
      {travelsFor ? (
        <TravelsDialog person={travelsFor} token={token} onClose={() => setTravelsFor(null)} />
      ) : null}
    </div>
  );
}

/** WhatsApp (the shared WhatsApp window: app, web, download) and Email (not set up yet). */
function ContactChannels({ row, token }) {
  return (
    <div className="co-channels">
      <WhatsAppButton countryCode={row.mobileCountryCode} mobileNo={row.mobileNo} name={row.name} token={token} />
      <span className="co-channel-tip" title="Email will come later, once mail is set up">
        <button type="button" className="co-channel" disabled aria-label="Email: will come later, once mail is set up">
          <Mail size={13} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
