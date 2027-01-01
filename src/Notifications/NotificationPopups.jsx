// Release V9 · Live notifications (2026-12-28): a small popup for a notification that just arrived.
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const SHOWN_FOR_MS = 8000;

function Popup({ notification, onOpen, onClose }) {
  useEffect(() => {
    const timer = setTimeout(() => onClose(notification), SHOWN_FOR_MS);
    return () => clearTimeout(timer);
  }, [notification, onClose]);
  return (
    <div className="flex items-start gap-2 rounded-lg border border-gray-200 border-l-4 border-l-blue-600 bg-white p-3 shadow-lg">
      <button type="button" onClick={() => onOpen(notification)} className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-medium text-gray-900">{notification.title}</span>
        <span className="block break-words text-xs text-gray-600">{notification.message}</span>
      </button>
      <button type="button" aria-label="Close" onClick={() => onClose(notification)} className="rounded p-1 text-gray-500 hover:bg-gray-100"><X size={15} /></button>
    </div>
  );
}

export default function NotificationPopups({ popups, onOpen, onClose }) {
  return createPortal(
    <div role="status" className="fixed right-3 top-20 z-[60] w-80 max-w-[calc(100vw-1.5rem)] space-y-2">
      {popups.map((n) => <Popup key={n.notificationId} notification={n} onOpen={onOpen} onClose={onClose} />)}
    </div>,
    document.body
  );
}
