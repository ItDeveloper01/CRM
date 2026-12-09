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
export function TextInput({ className = "", ...props }) {
  return <input {...props} className={`w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 transition placeholder:text-slate-400 focus:outline-none focus:ring-2 ${className}`} />;
}

export function SelectInput({ children, className = "", ...props }) {
  return <select {...props} className={`w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 ${className}`}>{children}</select>;
}

export function SectionTitle({ children, hint }) {
  return <div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-semibold text-slate-900">{children}</h3>{hint && <span className="text-xs text-slate-400">{hint}</span>}</div>;
}
