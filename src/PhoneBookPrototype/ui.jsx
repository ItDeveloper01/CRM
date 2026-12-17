// PROTOTYPE: small UI pieces shared by the prototype screens (Tailwind, like the rest of the CRM).
import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// Rendered into <body> (portal): the Phone Book editor is one <form>, and a dialog inside it
// would save the contact when Enter is pressed in one of its inputs.
export function Modal(props) {
  return createPortal(<ModalBody {...props} />, document.body);
}

function ModalBody({ title, subtitle, onClose, children, footer, width = "max-w-2xl" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:p-8"
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
      onSubmit={(e) => e.stopPropagation()}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className={`w-full ${width} rounded-xl bg-white shadow-xl`}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

const TAG_STYLES = {
  ok: "bg-green-100 text-green-800",
  warn: "bg-amber-100 text-amber-800",
  bad: "bg-red-100 text-red-800",
  info: "bg-sky-100 text-sky-800",
  none: "bg-slate-100 text-slate-600",
};

export function Tag({ tone = "none", children, title }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${TAG_STYLES[tone]}`}>
      {children}
    </span>
  );
}

export function Button({ variant = "secondary", className = "", children, ...props }) {
  const styles = {
    primary: "bg-blue-600 text-white hover:bg-blue-700 border-transparent",
    secondary: "bg-white text-slate-700 hover:bg-slate-50 border-slate-300",
    ghost: "bg-transparent text-blue-700 hover:bg-blue-50 border-transparent",
    danger: "bg-white text-red-700 hover:bg-red-50 border-red-200",
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

// A label ending in " *" is required: the star is shown in red
const labelWithStar = (label) =>
  typeof label === "string" && label.endsWith(" *")
    ? <>{label.slice(0, -2)} <span className="text-red-600" aria-hidden="true">*</span><span className="sr-only">(required)</span></>
    : label;

export function Field({ label, error, hint, className = "", children }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{labelWithStar(label)}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-xs text-red-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}

const STATUS_RING = {
  ok: "border-green-400 bg-green-50",
  warn: "border-amber-400 bg-amber-50",
  bad: "border-red-400 bg-red-50",
};

export function Input({ status, className = "", ...props }) {
  return (
    <input
      {...props}
      className={`w-full rounded-lg border px-2.5 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${STATUS_RING[status] || "border-gray-300 bg-white"} ${className}`}
    />
  );
}

export function Select({ className = "", children, ...props }) {
  return (
    <select {...props} className={`w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 ${className}`}>
      {children}
    </select>
  );
}

// For inputs placed inside the Phone Book <form>: Enter runs onEnter instead of saving the contact.
export const enterKey = (onEnter) => (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    onEnter();
  }
};

export const fullName = (p) => [p?.firstName, p?.lastName].filter(Boolean).join(" ");
export const initials = (p) => ((p?.firstName?.[0] || "") + (p?.lastName?.[0] || "")).toUpperCase();
