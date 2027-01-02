// Release V9 · Live notifications (2026-12-28): marks a quote conversation as read while it is on the screen.
import { useEffect } from "react";
import { markQuoteRead, setOpenQuote, useQuoteNews } from "./notificationStore";

/** Returns a key that changes when something new arrived in this conversation. */
export default function useOpenQuote(side, id, token) {
  const { unreadIds, newsKey } = useQuoteNews(side, id);
  const hasUnread = unreadIds.size > 0;

  useEffect(() => {
    setOpenQuote(side, id);
    return () => setOpenQuote("");
  }, [side, id]);

  useEffect(() => {
    if (!hasUnread) return undefined;
    const read = () => { if (document.visibilityState === "visible") markQuoteRead(side, id, token); };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [side, id, token, hasUnread, newsKey]);

  return newsKey;
}
