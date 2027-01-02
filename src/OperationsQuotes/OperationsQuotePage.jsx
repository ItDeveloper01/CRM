// Release V9 · Operations quote requests (2026-12-28): one request on its own page, from a notification or an email.
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useGetSessionUser } from "../SessionContext";
import OperationsConversation from "./OperationsConversation";

export default function OperationsQuotePage() {
  const { id } = useParams();
  const { user } = useGetSessionUser();
  const navigate = useNavigate();
  return (
    <div className="flex h-full min-h-[30rem] flex-col gap-2 rounded-lg bg-white p-3 shadow-sm">
      <button type="button" onClick={() => navigate("/dashboard")} className="inline-flex items-center gap-2 self-start rounded-lg px-2 py-1 text-sm font-medium text-gray-700 hover:bg-gray-100"><ArrowLeft size={18} aria-hidden="true" /> All quote requests</button>
      <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-slate-200">
        <OperationsConversation key={id} id={Number(id)} token={user?.token} />
      </div>
    </div>
  );
}
