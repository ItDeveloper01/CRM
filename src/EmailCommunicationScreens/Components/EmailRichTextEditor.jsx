import React, { useEffect, useMemo, useRef } from "react";
import JoditEditor from "jodit-react";

// =====================================================================
// Rich text editor for administrative emails (Jodit).
//
// - `value` is only the initial content: change `resetKey` to load new
//   content (template / draft). Typing is reported through onChange and
//   is not fed back into the editor, so the cursor never jumps.
// - Inserted or pasted images become data: URLs here; they are uploaded
//   as inline images (cid:) when the email is saved or sent.
// - "Signature" inserts the user's saved signature (getSignatureHtml).
// - Files dropped or pasted into the editor never reach Jodit's uploader
//   (its file reading fails without an error handler and crashes the page):
//   JPG/PNG images are read here and inserted where they are dropped; other
//   files (Excel, Word, PDF...) go to onFilesDropped and become attachments.
// =====================================================================

const INLINE_IMAGE_TYPES = /^image\/(png|jpe?g)$/i;

const TOOLBAR_BUTTONS = [
  "undo",
  "redo",
  "|",
  "bold",
  "italic",
  "underline",
  "strikethrough",
  "|",
  "font",
  "fontsize",
  "brush",
  "|",
  "align",
  "ul",
  "ol",
  "outdent",
  "indent",
  "|",
  "link",
  "table",
  "image",
  "hr",
  "|",
  "eraser",
  "fullsize",
];

const EmailRichTextEditor = ({
  value,
  resetKey,
  onChange,
  placeholder = "Write your message...",
  height = 420,
  getSignatureHtml,
  onEditSignature,
  onFilesDropped,
  onError,
  maxImageBytes = 10 * 1024 * 1024,
}) => {
  const wrapperRef = useRef(null);
  const editorRef = useRef(null);

  const errorRef = useRef(onError);
  errorRef.current = onError;
  const maxImageRef = useRef(maxImageBytes);
  maxImageRef.current = maxImageBytes;

  const filesDroppedRef = useRef(onFilesDropped);
  filesDroppedRef.current = onFilesDropped;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const signatureRef = useRef(getSignatureHtml);
  signatureRef.current = getSignatureHtml;

  const editSignatureRef = useRef(onEditSignature);
  editSignatureRef.current = onEditSignature;

  // Capture-phase listeners on the wrapper run before Jodit's own handlers.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return undefined;

    const readAsDataUrl = (file) =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || new Error("read failed"));
        reader.readAsDataURL(file);
      });

    const insertImages = async (images, point) => {
      const editor = editorRef.current;
      if (!editor) return;

      if (point && typeof editor.s.insertCursorAtPoint === "function") {
        try {
          editor.s.insertCursorAtPoint(point.x, point.y);
        } catch {
          // Keep the current cursor position.
        }
      }

      const problems = [];
      for (const file of images) {
        if (file.size > maxImageRef.current) {
          problems.push(`${file.name || "Image"}: larger than ${Math.round(maxImageRef.current / (1024 * 1024))} MB.`);
          continue;
        }
        try {
          const dataUrl = await readAsDataUrl(file);
          editor.s.insertImage(dataUrl, null, 400);
        } catch {
          problems.push(`${file.name || "Image"}: the image could not be read. Save it to your computer and try again.`);
        }
      }
      if (problems.length) errorRef.current?.(problems.join("\n"));
    };

    const intercept = (event, files, point) => {
      const list = Array.from(files || []);
      if (list.length === 0) return;
      event.preventDefault();
      event.stopPropagation();

      const images = list.filter((f) => INLINE_IMAGE_TYPES.test(f.type));
      const others = list.filter((f) => !INLINE_IMAGE_TYPES.test(f.type));
      if (others.length) filesDroppedRef.current?.(others);
      if (images.length) insertImages(images, point);
    };

    const onDrop = (event) => {
      wrapper.querySelectorAll(".jodit_drag_hover").forEach((el) => el.classList.remove("jodit_drag_hover"));
      intercept(event, event.dataTransfer?.files, { x: event.clientX, y: event.clientY });
    };
    const onPaste = (event) => intercept(event, event.clipboardData?.files);

    wrapper.addEventListener("drop", onDrop, true);
    wrapper.addEventListener("paste", onPaste, true);
    return () => {
      wrapper.removeEventListener("drop", onDrop, true);
      wrapper.removeEventListener("paste", onPaste, true);
    };
  }, []);

  const config = useMemo(
    () => ({
      readonly: false,
      autofocus: false,
      height,
      minHeight: 300,
      placeholder,
      toolbarAdaptive: false,
      toolbarSticky: false,
      buttons: TOOLBAR_BUTTONS,
      extraButtons: [
        {
          name: "signature",
          text: "Signature",
          tooltip: "Insert your signature",
          exec: (editor) => {
            const html = signatureRef.current?.();
            if (html) {
              editor.s.insertHTML(`<br>${html}`);
            } else if (editSignatureRef.current) {
              editSignatureRef.current();
            }
          },
        },
      ],
      showCharsCounter: false,
      showWordsCounter: false,
      showXPathInStatusbar: false,
      askBeforePasteHTML: false,
      askBeforePasteFromWord: false,
      defaultActionOnPaste: "insert_as_html",
      uploader: { insertImageAsBase64URI: true },
      imageDefaultWidth: 400,
      link: { noFollowCheckbox: false, openInNewTabCheckbox: true },
      disablePlugins: "speech-recognize,ai-assistant,file,video,print,preview,about",
      style: { fontFamily: "Arial, Helvetica, sans-serif", fontSize: "14px" },
    }),
    // Recreate the editor only when the content is reset or the size changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [height, placeholder, resetKey]
  );

  return (
    <div ref={wrapperRef} className="email-rich-text-editor rounded-lg border border-gray-200 overflow-hidden">
      <JoditEditor
        key={resetKey}
        editorRef={(editor) => {
          editorRef.current = editor;
        }}
        value={value}
        config={config}
        onChange={(html) => onChangeRef.current?.(html)}
        onBlur={(html) => onChangeRef.current?.(html)}
      />
    </div>
  );
};

export default EmailRichTextEditor;
