// Release V8 · WhatsApp: the green WhatsApp button for any screen. It opens the shared WhatsApp window.
// Give leadId for a saved lead, or countryCode + mobileNo for a number on screen; token = the login token.
// Hidden when there is no number yet, unless alwaysShow (then greyed out until a number is typed).
// withLabel shows "WhatsApp" next to the logo.
import { useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import WhatsAppDialog from "./WhatsAppDialog";
import { looksLikeWhatsAppNumber } from "./whatsAppApi";
import "./WhatsApp.css";

export default function WhatsAppButton({ leadId, countryCode, mobileNo, name, token, withLabel = false, alwaysShow = false, className = "" }) {
  const [open, setOpen] = useState(false);
  const hasNumber = !!leadId || looksLikeWhatsAppNumber(mobileNo);
  if (!hasNumber && !alwaysShow) return null;
  const who = name || "this person";

  return (
    <>
      <button type="button" className={`wa-trigger${withLabel ? " has-label" : ""} ${className}`.trim()}
        // Keep focus where it is on mouse-down: a form's "on leaving the field" check (e.g. the lead form's
        // duplicate-number check) would otherwise run first and swallow this click
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen(true)} disabled={!hasNumber}
        title={hasNumber ? "WhatsApp: message, send a brochure or call" : "Type the mobile number first to open WhatsApp"}
        aria-label={hasNumber ? `WhatsApp ${who}` : "WhatsApp: type the mobile number first"}>
        <FaWhatsapp size={withLabel ? 15 : 14} aria-hidden="true" />
        {withLabel ? <span>WhatsApp</span> : null}
      </button>
      {open ? (
        <WhatsAppDialog leadId={leadId} countryCode={countryCode} mobileNo={mobileNo} name={name} token={token}
          onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
