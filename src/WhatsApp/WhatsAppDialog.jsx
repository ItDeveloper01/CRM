// Release V8 · WhatsApp: the choices for opening a WhatsApp chat with one person, shared by every screen
// (My Calls, Lead Generation, ...). The links come from api/WhatsApp, so numbers are cleaned up in one place.
// A web page cannot see whether WhatsApp is installed or logged in on this device, so the user picks:
// the WhatsApp app, WhatsApp Web (with how to log in), or download WhatsApp. After "Open WhatsApp app"
// we watch for the page losing focus (the app or the browser's "Open WhatsApp?" prompt taking over);
// if nothing happens we say so and point to WhatsApp Web.
import { useEffect, useRef, useState } from "react";
import { Download, Globe, Monitor, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { getWhatsAppChatLinksForLead, getWhatsAppChatLinksForNumber } from "./whatsAppApi";
import "./WhatsApp.css";

const APP_WAIT_MS = 2000;

/** Give leadId for a saved lead, or countryCode + mobileNo for a number on screen. name is shown in the title. */
export default function WhatsAppDialog({ leadId, countryCode, mobileNo, name, token, onClose }) {
  const [links, setLinks] = useState(null);
  const [error, setError] = useState("");
  const [appState, setAppState] = useState("idle"); // idle | trying | opened | notOpened
  const closeRef = useRef(null);
  const cleanupRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = leadId
      ? getWhatsAppChatLinksForLead(leadId, token, controller.signal)
      : getWhatsAppChatLinksForNumber({ countryCode, mobileNo, name }, token, controller.signal);
    load.then(setLinks).catch((loadError) => {
      if (loadError.name !== "AbortError") setError(loadError.message);
    });
    return () => controller.abort();
  }, [leadId, countryCode, mobileNo, name, token]);

  useEffect(() => {
    // Move focus into the window, unless the user is still in a form field (leaving it would start that
    // field's own checks, such as the lead form's duplicate-number check, behind this window)
    if (!(document.activeElement instanceof HTMLInputElement)) closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      cleanupRef.current?.();
    };
  }, [onClose]);

  const openApp = () => {
    cleanupRef.current?.();
    setAppState("trying");
    let left = false;
    const onLeave = () => { left = true; };
    const onVisibility = () => { if (document.hidden) left = true; };
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setTimeout(() => {
      cleanupRef.current?.();
      setAppState(left ? "opened" : "notOpened");
    }, APP_WAIT_MS);
    cleanupRef.current = () => {
      window.clearTimeout(timer);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanupRef.current = null;
    };
    window.location.href = links.appLink;
  };

  const shownName = name || links?.name || "";
  const number = links?.displayNumber || [countryCode, mobileNo].filter(Boolean).join(" ");

  return (
    <div className="wa-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="wa-dialog" role="dialog" aria-modal="true" aria-labelledby="wa-dialog-title">
        <div className="wa-head">
          <div>
            <h2 id="wa-dialog-title"><FaWhatsapp className="wa-logo" aria-hidden="true" /> WhatsApp {shownName}</h2>
            <p>{number ? `${number} · ` : ""}message, send a brochure or call</p>
          </div>
          <button ref={closeRef} type="button" className="wa-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {error ? <p className="wa-message is-error" role="alert">{error}</p> : null}
        {!error && !links ? <p className="wa-message" role="status">Getting WhatsApp ready…</p> : null}
        {links && !links.usable ? <p className="wa-message is-error" role="alert">There is no usable mobile number to open in WhatsApp.</p> : null}

        {links?.usable ? (
          <div className="wa-body">
            <div className="wa-option">
              <button type="button" className="wa-button is-primary" onClick={openApp} disabled={appState === "trying"}>
                <Monitor size={15} aria-hidden="true" /> {appState === "trying" ? "Opening WhatsApp…" : "Open WhatsApp app"}
              </button>
              <p className="wa-sub">WhatsApp installed on this computer or phone. Your browser may ask "Open WhatsApp?": choose Open.</p>
              {appState === "opened" ? (
                <p className="wa-note is-ok" role="status">WhatsApp opened. If it did not show the chat, use WhatsApp Web below.</p>
              ) : null}
              {appState === "notOpened" ? (
                <p className="wa-note is-warn" role="alert">
                  WhatsApp did not open, so it is probably not installed on this device.
                  Use <strong>WhatsApp Web</strong> below, or download WhatsApp.
                </p>
              ) : null}
            </div>

            <div className="wa-option">
              {/* A named tab: the next chat opens in the same WhatsApp Web tab, so WhatsApp never asks "Use here" */}
              <a className="wa-button" href={links.webLink} target={links.webTabName} rel="noreferrer">
                <Globe size={15} aria-hidden="true" /> Open WhatsApp Web
              </a>
              <p className="wa-sub">
                Opens in its own browser tab, no install needed. The next chat opens in that same tab.
                Close any other WhatsApp Web tab first, or WhatsApp asks you to choose "Use here".
              </p>
              <div className="wa-login">
                <strong>Not logged in? WhatsApp Web shows a QR code.</strong>
                <ol>
                  <li>Open WhatsApp on your phone.</li>
                  <li>Tap <strong>Settings</strong> (iPhone) or <strong>⋮ menu</strong> (Android), then <strong>Linked devices</strong>.</li>
                  <li>Tap <strong>Link a device</strong> and scan the QR code on the screen.</li>
                </ol>
              </div>
            </div>

            <p className="wa-note">
              <strong>WhatsApp says "the phone number isn't on WhatsApp"?</strong> Then {links.displayNumber} has no
              WhatsApp account: the person uses another number for WhatsApp, or none. Call them instead and ask for
              their WhatsApp number. The person does not need to be in your chats or saved on your phone.
            </p>

            <div className="wa-foot">
              No WhatsApp at all?{" "}
              <a href={links.downloadUrl} target="_blank" rel="noreferrer">
                <Download size={13} aria-hidden="true" /> Download WhatsApp
              </a>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
