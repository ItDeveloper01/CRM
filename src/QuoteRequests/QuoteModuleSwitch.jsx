// Release V9 · Quote requests (2027-01-01): switches the quote feature on or off, on Admin > Email Configurations.
import { useState } from "react";
import { ToggleRight } from "lucide-react";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { saveQuoteModule } from "../api/quoteRequestApi";
import { setQuoteModule, useQuoteModule } from "./quoteModule";

export default function QuoteModuleSwitch() {
  const { user } = useGetSessionUser();
  const { showMessage } = useMessageBox();
  const { isOn, isLoading } = useQuoteModule(user?.token);
  const [isSaving, setIsSaving] = useState(false);

  const change = async () => {
    setIsSaving(true);
    try {
      const saved = await saveQuoteModule(!isOn, user?.token);
      setQuoteModule(saved.isOn);
      showMessage(`Operations quote feature is ${saved.isOn ? "on" : "off"}. Other users see the change when they refresh the page.`, MESSAGE_TYPES.INFO);
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section aria-labelledby="quote-module" className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
      <div>
        <h2 id="quote-module" className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <ToggleRight size={16} className="text-blue-600" aria-hidden="true" />
          Operations quote feature
        </h2>
        <p id="quote-module-hint" className="text-xs text-gray-500">
          {isOn
            ? "On: quote conversations, My quote requests and the Operations screens, for FIT Domestic and International."
            : "Off: a FIT Domestic lead only emails its quote request, with the FT number and the sender in CC."}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-labelledby="quote-module"
        aria-describedby="quote-module-hint"
        disabled={isLoading || isSaving}
        onClick={change}
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden="true" className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${isOn ? "bg-blue-600" : "bg-gray-400"}`}>
          <span className={`h-5 w-5 rounded-full bg-white transition-transform ${isOn ? "translate-x-5" : ""}`} />
        </span>
        {isOn ? "On" : "Off"}
      </button>
    </section>
  );
}
