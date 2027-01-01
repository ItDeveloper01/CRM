// Release V9 · FIT quote requests (2026-12-26): how FT numbers are built, on Admin > Email Configurations.
// Has its own Save button: the recipients above it are saved separately.
import { useEffect, useState } from "react";
import { Hash, Save } from "lucide-react";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { getFTNumberSettings, saveFTNumberSettings } from "../api/quoteRequestApi";
import { FT_PREFIX_MAX, FT_SERIAL_DIGITS_MAX, ftNumberExample, ftPrefixError } from "./quoteRequestRules";

const input = "rounded-md border px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-300";
const digitOptions = Array.from({ length: FT_SERIAL_DIGITS_MAX }, (_, i) => i + 1);

export default function FTNumberSettings() {
  const { user: sessionUser } = useGetSessionUser();
  const { showMessage } = useMessageBox();
  const token = sessionUser?.token;
  const [saved, setSaved] = useState([]);
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("loading"); // loading, ready, saving or failed
  const [loadError, setLoadError] = useState("");

  const show = (settings) => {
    setSaved(settings);
    setRows(settings);
    setStatus("ready");
  };

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    getFTNumberSettings(token, controller.signal).then(show).catch((error) => {
      if (controller.signal.aborted) return;
      setLoadError(error.message);
      setStatus("failed");
    });
    return () => controller.abort();
  }, [token]);

  const update = (tripType, change) =>
    setRows((current) => current.map((row) => (row.tripType === tripType ? { ...row, ...change } : row)));

  const isChanged = JSON.stringify(rows) !== JSON.stringify(saved);
  const hasError = rows.some((row) => ftPrefixError(row.prefix));

  const save = async () => {
    setStatus("saving");
    try {
      show(await saveFTNumberSettings(rows.map((row) => ({ ...row, prefix: row.prefix.trim() })), token));
      showMessage("FT number settings saved. They are used from the next FIT lead on.", MESSAGE_TYPES.INFO);
    } catch (error) {
      setStatus("ready");
      showMessage(error.message, MESSAGE_TYPES.ERROR);
    }
  };

  return (
    <section aria-labelledby="ft-number-settings" className="shrink-0 rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="border-b border-gray-200 px-4 py-3">
        <h2 id="ft-number-settings" className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <Hash size={16} className="text-blue-600" aria-hidden="true" />
          FT number settings
        </h2>
        <p className="text-xs text-gray-500">
          Number = prefix + month and year + serial. Numbers already given do not change; a new prefix starts again at 1.
        </p>
      </div>

      {status === "loading" && <p className="px-4 py-3 text-xs text-gray-500">Loading FT number settings...</p>}
      {status === "failed" && <p role="alert" className="px-4 py-3 text-xs text-red-700">{loadError}</p>}

      {(status === "ready" || status === "saving") && (
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
          <div className="space-y-3">
            {rows.map((row) => {
              const error = ftPrefixError(row.prefix);
              const id = `ft-${row.tripType}`;
              return (
                <div key={row.tripType} className="flex flex-wrap items-start gap-x-4 gap-y-2 text-xs">
                  <span className="w-28 pt-6 font-medium text-gray-700">FIT {row.tripType}</span>
                  <div>
                    <label htmlFor={`${id}-prefix`} className="block pb-1 text-gray-600">{row.tripType} prefix</label>
                    <input
                      id={`${id}-prefix`}
                      value={row.prefix}
                      maxLength={FT_PREFIX_MAX}
                      disabled={status === "saving"}
                      onChange={(e) => update(row.tripType, { prefix: e.target.value })}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-error` : undefined}
                      className={`${input} w-48 ${error ? "border-red-500" : "border-gray-300"}`}
                    />
                    {error && <p id={`${id}-error`} className="mt-1 text-red-600">{error}</p>}
                  </div>
                  <div>
                    <label htmlFor={`${id}-digits`} className="block pb-1 text-gray-600">{row.tripType} serial digits</label>
                    <select
                      id={`${id}-digits`}
                      value={row.serialDigits}
                      disabled={status === "saving"}
                      onChange={(e) => update(row.tripType, { serialDigits: Number(e.target.value) })}
                      className={`${input} w-24 border-gray-300 bg-white`}
                    >
                      {digitOptions.map((digits) => <option key={digits} value={digits}>{digits}</option>)}
                    </select>
                  </div>
                  {!error && (
                    <p className="pt-6 text-gray-600">Example: <strong className="text-gray-800">{ftNumberExample(row)}</strong></p>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={save}
            disabled={status === "saving" || !isChanged || hasError}
            className="flex items-center gap-2 whitespace-nowrap rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={15} aria-hidden="true" />
            {status === "saving" ? "Saving..." : "Save FT number settings"}
          </button>
        </div>
      )}
    </section>
  );
}
