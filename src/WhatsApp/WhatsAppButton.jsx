// Release V8 · WhatsApp: the green WhatsApp button for any screen. It opens the shared WhatsApp window.
// Give leadId for a saved lead, or countryCode + mobileNo for a number on screen; token = the login token.
// Hidden when there is no number yet, unless alwaysShow (then greyed out until a number is typed).
// withLabel shows "WhatsApp" next to the logo.
// 2026-12-23: once the user has chosen "app" or "web" on this computer (remembered), a click opens the
// chat that way directly; the small arrow next to the button shows the options again.
import { useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { ChevronDown } from "lucide-react";
import WhatsAppDialog from "./WhatsAppDialog";
import { getWhatsAppOpenChoice, looksLikeWhatsAppNumber } from "./whatsAppApi";
import "./WhatsApp.css";

/** Name of the browser tab WhatsApp Web opens in (the server sends the same name with the links). */
const WEB_TAB_NAME = "girikand-whatsapp-web";

export default function WhatsAppButton({ leadId, countryCode, mobileNo, name, token, withLabel = false, alwaysShow = false, className = "" }) {
  const [dialog, setDialog] = useState(null); // null | { autoOpen, webTab }
  const [choice, setChoice] = useState(getWhatsAppOpenChoice);
  const hasNumber = !!leadId || looksLikeWhatsAppNumber(mobileNo);
  if (!hasNumber && !alwaysShow) return null;
  const who = name || "this person";

  const openChat = () => {
    const remembered = getWhatsAppOpenChoice();
    setChoice(remembered);
    if (remembered === "web") {
      // Open the tab now, inside the click (a tab opened after the links load would be blocked as a pop-up)
      const webTab = window.open("about:blank", WEB_TAB_NAME);
      setDialog({ autoOpen: "web", webTab });
    } else {
      setDialog({ autoOpen: remembered, webTab: null });
    }
  };

  const title = !hasNumber
    ? "Type the mobile number first to open WhatsApp"
    : choice === "app"
      ? "Open the chat in the WhatsApp app (arrow: other options)"
      : choice === "web"
        ? "Open the chat in WhatsApp Web (arrow: other options)"
        : "WhatsApp: message, send a brochure or call";

  return (
    <>
      <span className="wa-trigger-group">
        <button type="button" className={`wa-trigger${withLabel ? " has-label" : ""}${choice && hasNumber ? " has-menu" : ""} ${className}`.trim()}
          // Keep focus where it is on mouse-down: a form's "on leaving the field" check (e.g. the lead form's
          // duplicate-number check) would otherwise run first and swallow this click
          onMouseDown={(event) => event.preventDefault()}
          onClick={openChat} disabled={!hasNumber}
          title={title}
          aria-label={hasNumber ? `WhatsApp ${who}` : "WhatsApp: type the mobile number first"}>
          <FaWhatsapp size={withLabel ? 15 : 14} aria-hidden="true" />
          {withLabel ? <span>WhatsApp</span> : null}
        </button>
        {choice && hasNumber ? (
          <button type="button" className="wa-trigger wa-trigger-menu"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setDialog({ autoOpen: null, webTab: null })}
            title="WhatsApp options: app, WhatsApp Web, change the remembered choice"
            aria-label="WhatsApp options">
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        ) : null}
      </span>
      {dialog ? (
        <WhatsAppDialog leadId={leadId} countryCode={countryCode} mobileNo={mobileNo} name={name} token={token}
          autoOpen={dialog.autoOpen} webTab={dialog.webTab}
          onChoiceChange={setChoice}
          onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}
