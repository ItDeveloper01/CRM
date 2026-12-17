import React, { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { FileText, FileSpreadsheet, Image as ImageIcon, Paperclip, Trash2, Download, Loader2, UploadCloud } from "lucide-react";
import {
  fetchAdministrativeEmailFile,
  getEmailApiErrorMessage,
  removeAdministrativeEmailAttachment,
  uploadAdministrativeEmailFile,
} from "../../api/emailCommunicationApi";
import { formatFileSize, getValue } from "./emailHtmlUtils";

// =====================================================================
// Attachment list with upload (progress per file), type / size checks,
// download and remove. Files are uploaded one by one as they are chosen;
// the email only stores their Ids. The parent can add files dropped
// elsewhere on the page through ref.addFiles(files).
// =====================================================================

const iconFor = (fileName) => {
  const ext = (fileName || "").split(".").pop().toLowerCase();
  if (["jpg", "jpeg", "png"].includes(ext)) return ImageIcon;
  if (["xls", "xlsx"].includes(ext)) return FileSpreadsheet;
  return FileText;
};

let localKey = 0;

export const downloadEmailAttachment = async (token, attachment, onError) => {
  try {
    const blob = await fetchAdministrativeEmailFile(token, { id: attachment.id });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = attachment.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (error) {
    onError?.(getEmailApiErrorMessage(error, "The file could not be downloaded."));
  }
};

const EmailAttachment = forwardRef(({ token, access, attachments, onAttachmentsChange, onError, disabled }, ref) => {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  const allowed = access?.allowedAttachmentExtensions || [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".jpg", ".jpeg", ".png"];
  const maxFile = access?.maxFileSizeBytes || 10 * 1024 * 1024;
  const maxTotal = access?.maxTotalAttachmentBytes || 18 * 1024 * 1024;

  const uploaded = attachments.filter((a) => a.id);
  const totalSize = uploaded.reduce((sum, a) => sum + (Number(a.fileSize) || 0), 0);
  const isUploading = attachments.some((a) => a.uploading);

  const updateItem = (key, changes) =>
    onAttachmentsChange((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    let runningTotal = totalSize;
    const accepted = [];
    const problems = [];

    files.forEach((file) => {
      const ext = `.${file.name.split(".").pop().toLowerCase()}`;
      if (!allowed.includes(ext)) problems.push(`${file.name}: file type not allowed.`);
      else if (file.size <= 0) problems.push(`${file.name}: the file is empty.`);
      else if (file.size > maxFile) problems.push(`${file.name}: larger than ${formatFileSize(maxFile)}.`);
      else if (runningTotal + file.size > maxTotal) problems.push(`${file.name}: total attachments would exceed ${formatFileSize(maxTotal)}.`);
      else {
        runningTotal += file.size;
        accepted.push(file);
      }
    });

    if (problems.length) onError?.(problems.join("\n"));

    const items = accepted.map((file) => ({
      key: `local-${(localKey += 1)}`,
      fileName: file.name,
      fileSize: file.size,
      uploading: true,
      progress: 0,
      file,
    }));

    if (items.length === 0) return;
    onAttachmentsChange((list) => [...list, ...items]);

    for (const item of items) {
      try {
        const result = await uploadAdministrativeEmailFile(token, item.file, false, (progress) =>
          updateItem(item.key, { progress })
        );
        updateItem(item.key, {
          id: getValue(result, "id"),
          fileName: getValue(result, "fileName"),
          fileSize: getValue(result, "fileSize"),
          contentType: getValue(result, "contentType"),
          uploading: false,
          progress: 100,
          file: undefined,
        });
      } catch (error) {
        onAttachmentsChange((list) => list.filter((a) => a.key !== item.key));
        onError?.(`${item.fileName}: ${getEmailApiErrorMessage(error, "upload failed.")}`);
      }
    }
  };

  useImperativeHandle(ref, () => ({
    addFiles: (files) => {
      if (!disabled) handleFiles(files);
    },
  }));

  const handleRemove = async (item) => {
    onAttachmentsChange((list) => list.filter((a) => a.key !== item.key));
    if (item.id) {
      try {
        await removeAdministrativeEmailAttachment(token, item.id);
      } catch {
        // The file is already detached from the email in the UI; when the draft is
        // saved or sent, the server also drops attachments that are not listed.
      }
    }
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (!disabled) handleFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
          dragOver ? "border-blue-400 bg-blue-50" : "border-gray-200 bg-gray-50"
        }`}
      >
        <UploadCloud size={22} className="text-gray-400" />
        <p className="text-sm text-gray-600">
          Drag files here or{" "}
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="font-medium text-blue-600 hover:underline disabled:opacity-50"
          >
            browse
          </button>
        </p>
        <p className="text-xs text-gray-400">
          {allowed.map((e) => e.replace(".", "").toUpperCase()).join(", ")} · up to {formatFileSize(maxFile)} each ·{" "}
          {formatFileSize(maxTotal)} in total
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept={allowed.join(",")}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {attachments.length > 0 && (
        <ul className="mt-3 space-y-2">
          {attachments.map((item) => {
            const Icon = iconFor(item.fileName);
            return (
              <li key={item.key} className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2">
                <Icon size={18} className="shrink-0 text-gray-500" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-gray-800">{item.fileName}</div>
                  {item.uploading ? (
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${item.progress || 0}%` }} />
                    </div>
                  ) : (
                    <div className="text-xs text-gray-500">{formatFileSize(item.fileSize)}</div>
                  )}
                </div>
                {item.uploading ? (
                  <Loader2 size={16} className="animate-spin text-blue-500" />
                ) : (
                  <>
                    <button
                      type="button"
                      title="Download"
                      onClick={() => downloadEmailAttachment(token, item, onError)}
                      className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                    >
                      <Download size={16} />
                    </button>
                    <button
                      type="button"
                      title="Remove"
                      disabled={disabled}
                      onClick={() => handleRemove(item)}
                      className="rounded p-1 text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
        <Paperclip size={13} />
        {uploaded.length} file{uploaded.length === 1 ? "" : "s"} · {formatFileSize(totalSize)}
        {isUploading && <span className="text-blue-600"> · uploading...</span>}
      </div>
    </div>
  );
});

EmailAttachment.displayName = "EmailAttachment";

export default EmailAttachment;
