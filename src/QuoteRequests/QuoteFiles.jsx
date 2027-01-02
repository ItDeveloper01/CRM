// Release V9 · Quote requests (2026-12-26): the files of one message; a click downloads the file.
import { useState } from "react";
import { Paperclip } from "lucide-react";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import { fileSize } from "./quoteFileRules";

// download: (file, token) => Promise
export default function QuoteFiles({ files, token, download }) {
  const { showMessage } = useMessageBox();
  const [busyId, setBusyId] = useState(null);
  if (!files?.length) return null;

  const open = async (file) => {
    setBusyId(file.id);
    try {
      await download(file, token);
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ul className="mt-1 flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.id}>
          <button type="button" disabled={busyId !== null} onClick={() => open(file)} title={`Download ${file.fileName}`} className="inline-flex max-w-xs items-center gap-1 rounded-lg border border-gray-300 bg-white px-2 py-1 text-left text-blue-700 hover:bg-blue-50 disabled:text-gray-400">
            <Paperclip size={14} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{file.fileName}</span>
            <span className="whitespace-nowrap text-xs text-gray-500">{busyId === file.id ? "Downloading..." : fileSize(file.sizeBytes)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
