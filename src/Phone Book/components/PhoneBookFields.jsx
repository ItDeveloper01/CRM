import React from "react";

export function Field({ label, children, className = "" }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600 sm:text-[13px]">{label}</span>
      {children}
    </label>
  );
}

// Inputs focus like the Lead generation form (.border-highlight in LeadStyle.css):
// grey border, no outline, one 2px blue ring (Tailwind default ring colour).
// Tooltips: a filled box shows its full value on hover, so text cut off in a narrow box can still be read.
export function TextInput({ className = "", title, ...props }) {
  const filled = props.value !== undefined && props.value !== null && String(props.value).trim() !== "";
  const tooltip = title ?? (filled && props.type !== "password" ? String(props.value) : undefined);
  return <input {...props} title={tooltip} className={`w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 transition placeholder:text-slate-400 focus:outline-none focus:ring-2 ${className}`} />;
}

const showSelectedOptionTooltip = (event) => {
  const select = event.currentTarget;
  const option = select.options[select.selectedIndex];
  select.title = select.value && option ? option.text : "";
};

export function SelectInput({ children, className = "", onMouseEnter, onFocus, ...props }) {
  return <select
    {...props}
    onMouseEnter={(e) => { showSelectedOptionTooltip(e); onMouseEnter?.(e); }}
    onFocus={(e) => { showSelectedOptionTooltip(e); onFocus?.(e); }}
    className={`w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 ${className}`}>{children}</select>;
}

export function SectionTitle({ children, hint }) {
  return <div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-semibold text-slate-900">{children}</h3>{hint && <span className="text-xs text-slate-400">{hint}</span>}</div>;
}
