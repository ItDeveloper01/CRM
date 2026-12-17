import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileStack, History, Loader2, Mail, NotebookPen, ShieldAlert } from "lucide-react";
import { useGetSessionUser } from "../SessionContext";
import { getAdministrativeEmailAccess, getEmailApiErrorMessage } from "../api/emailCommunicationApi";
import SendEmail from "./SendEmail";
import EmailTemplates from "./EmailTemplates";
import EmailHistory from "./EmailHistory";
import EmailDrafts from "./EmailDrafts";

// =====================================================================
// Administration > Email Communication (route /EmailCommunication)
// Tabs: Send Email, Email Templates, Email History, Drafts.
// The active tab is kept in the URL (?tab=...), so the sidebar entry stays
// highlighted and tabs can be linked to. What the user may see comes from
// GetAdministrativeEmailAccess (RBAC permissions, enforced again by the API).
// =====================================================================

const TABS = [
  { key: "send", label: "Send Email", icon: Mail, allowed: (a) => a.canSend },
  { key: "templates", label: "Email Templates", icon: FileStack, allowed: (a) => a.canSend || a.canManageTemplates },
  { key: "history", label: "Email History", icon: History, allowed: (a) => a.canSend || a.canViewAllHistory },
  { key: "drafts", label: "Drafts", icon: NotebookPen, allowed: (a) => a.canSend },
];

const EmailCommunication = () => {
  const { user: sessionUser } = useGetSessionUser();
  const token = sessionUser?.token;
  const [searchParams, setSearchParams] = useSearchParams();

  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The composer loads a draft only when one is opened (not on every URL change).
  const [openDraft, setOpenDraft] = useState(() => ({
    id: searchParams.get("draftId") ? Number(searchParams.get("draftId")) : null,
    version: 0,
  }));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAdministrativeEmailAccess(token)
      .then((result) => !cancelled && setAccess(result))
      .catch((err) => !cancelled && setError(getEmailApiErrorMessage(err, "Email Communication could not be loaded.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const visibleTabs = useMemo(() => (access ? TABS.filter((t) => t.allowed(access)) : []), [access]);
  const requested = searchParams.get("tab");
  const activeTab = visibleTabs.find((t) => t.key === requested)?.key || visibleTabs[0]?.key;

  const goTo = (tab, extra = {}) => {
    const params = { tab };
    Object.entries(extra).forEach(([k, v]) => {
      if (v != null) params[k] = String(v);
    });
    setSearchParams(params);
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-gray-500">
        <Loader2 size={18} className="animate-spin" /> Loading Email Communication...
      </div>
    );
  }

  if (error || visibleTabs.length === 0) {
    return (
      <div className="m-6 flex flex-col items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white p-10 text-center">
        <ShieldAlert size={28} className="text-amber-500" />
        <h2 className="text-base font-semibold text-gray-900">Email Communication is not available</h2>
        <p className="max-w-md text-sm text-gray-500">
          {error || "You do not have permission to use Email Communication. Please contact your administrator."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-gray-50 px-4 sm:px-6">
      {/* Title and tabs stay at the top while the page scrolls. */}
      <div className="sticky top-0 z-30 -mx-4 mb-4 border-b border-gray-200 bg-gray-50 px-4 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pt-3">
          <div className="pb-2">
            <h1 className="text-lg font-semibold leading-tight text-gray-900">Email Communication</h1>
            <p className="text-xs text-gray-500">Send announcements and system notices to CRM users.</p>
          </div>

          <nav className="flex gap-1 overflow-x-auto" aria-label="Email Communication sections">
            {visibleTabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => goTo(key)}
                aria-current={activeTab === key ? "page" : undefined}
                className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm transition-colors ${
                  activeTab === key
                    ? "border-blue-600 font-medium text-blue-700"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      <div className="flex-1">
        {/* The composer stays mounted (hidden) on other tabs so an unsaved email is not lost. */}
        {access.canSend && (
          <div className={activeTab === "send" ? "h-full" : "hidden"}>
          <SendEmail
            key={`compose-${openDraft.version}`}
            access={access}
            token={token}
            sessionUser={sessionUser}
            draftId={openDraft.id}
            onDraftChange={(id) => {
              const params = { tab: "send" };
              if (id) params.draftId = String(id);
              setSearchParams(params, { replace: true });
            }}
            onSent={(emailId) => {
              setOpenDraft((d) => ({ id: null, version: d.version + 1 }));
              goTo("history", { emailId });
            }}
          />
          </div>
        )}
        {activeTab === "templates" && <EmailTemplates access={access} token={token} />}
        {activeTab === "history" && <EmailHistory access={access} token={token} highlightId={searchParams.get("emailId")} />}
        {activeTab === "drafts" && (
          <EmailDrafts
            token={token}
            onOpenDraft={(id) => {
              setOpenDraft((d) => ({ id, version: d.version + 1 }));
              goTo("send", { draftId: id });
            }}
          />
        )}
      </div>
    </div>
  );
};

export default EmailCommunication;
