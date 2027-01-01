// Release V9 · Quote requests (2026-12-28): the rich text box of a message. Only the formatting that the server keeps
// (QuoteMessageText.cs) is offered. Loaded on demand: Jodit is large.
import { useEffect, useMemo, useRef } from "react";
import JoditEditor from "jodit-react";

export default function QuoteTextEditor({ onChange, onFiles, placeholder }) {
  const wrapperRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;

  // Files dropped or pasted become attachments. Before Jodit's own handlers: its file reading can crash the page.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const takeFiles = (event) => {
      const files = Array.from((event.dataTransfer || event.clipboardData)?.files || []);
      if (files.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      onFilesRef.current(files);
    };
    wrapper.addEventListener("drop", takeFiles, true);
    wrapper.addEventListener("paste", takeFiles, true);
    return () => {
      wrapper.removeEventListener("drop", takeFiles, true);
      wrapper.removeEventListener("paste", takeFiles, true);
    };
  }, []);

  const config = useMemo(() => ({
    readonly: false,
    autofocus: true,
    height: 170,
    minHeight: 130,
    placeholder,
    toolbarAdaptive: false,
    toolbarSticky: false,
    buttons: ["bold", "italic", "underline", "|", "ul", "ol"],
    showCharsCounter: false,
    showWordsCounter: false,
    showXPathInStatusbar: false,
    askBeforePasteHTML: false,
    askBeforePasteFromWord: false,
    defaultActionOnPaste: "insert_clear_html",
    disablePlugins: "speech-recognize,ai-assistant,file,video,image,print,preview,about,add-new-line",
    style: { fontFamily: "Arial, Helvetica, sans-serif", fontSize: "14px" },
  }), [placeholder]);

  return (
    <div ref={wrapperRef} className="overflow-hidden rounded-lg border border-gray-300">
      <JoditEditor value="" config={config} onChange={(html) => onChangeRef.current(html)} />
    </div>
  );
}
