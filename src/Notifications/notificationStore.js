// Release V9 · Live notifications (2026-12-28): the notifications of the user, shared by the bell and the quote
// screens, so an open list or conversation follows by itself when something new arrives.
import { useMemo, useSyncExternalStore } from "react";
import axios from "axios";
import config from "../config";

let items = [];
let openQuote = ""; // the conversation on the screen: "sales:9"
const listeners = new Set();

const change = (next) => {
  items = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getItems = () => items;
const headers = (token) => ({ Authorization: `Bearer ${token}` });

export const useNotifications = () => useSyncExternalStore(subscribe, getItems);

export const clearNotifications = () => change([]);

/** Loads them all again: at the start, after the connection was lost, and when the user comes back to the tab. */
export async function loadNotifications(userId, token) {
  try {
    const { data } = await axios.get(`${config.apiUrl}/Notification/GetNotifications`, { params: { userId }, headers: headers(token) });
    if (Array.isArray(data)) change(data);
  } catch (error) {
    console.error("Error loading notifications", error);
  }
}

/** One that arrived live. False when it was already there. */
export function addNotification(notification) {
  if (!notification?.notificationId || items.some((n) => n.notificationId === notification.notificationId)) return false;
  change([notification, ...items]);
  return true;
}

export async function markNotificationRead(notification, token) {
  if (notification.isRead) return;
  const set = (isRead) => change(items.map((n) => (n.notificationId === notification.notificationId ? { ...n, isRead } : n)));
  set(true);
  try {
    await axios.post(`${config.apiUrl}/Notification/MarkAsRead`, null, { params: { notificationId: notification.notificationId }, headers: headers(token) });
  } catch (error) {
    set(false);
    throw error;
  }
}

// ---------- Quote requests ----------
// relatedEntityType, written by the servers: "SalesQuote:{holidayLeadId}" or "OperationsQuote:{quoteRequestId}"

/** { side: "sales" | "operations", id } or null */
export const quoteOf = (notification) => {
  const match = /^(Sales|Operations)Quote:(\d+)$/.exec(notification?.relatedEntityType || "");
  return match ? { side: match[1].toLowerCase(), id: Number(match[2]) } : null;
};

export const salesQuoteRoute = (holidayLeadId) => `/MyQuoteRequests?lead=${holidayLeadId}`;
export const operationsQuoteRoute = (quoteRequestId) => `/OperationsQuote/${quoteRequestId}`;

export const quoteRoute = (notification) => {
  const quote = quoteOf(notification);
  if (!quote) return null;
  return quote.side === "sales" ? salesQuoteRoute(quote.id) : operationsQuoteRoute(quote.id);
};

/**
 * unreadIds: the quotes with something the user has not seen.
 * newsKey: changes when something new arrived for this side, or for one quote when id is given; reload on it.
 */
export function useQuoteNews(side, id = null) {
  const all = useNotifications();
  return useMemo(() => {
    const unreadIds = new Set();
    let newsKey = 0;
    all.forEach((n) => {
      const quote = quoteOf(n);
      if (!quote || quote.side !== side || (id !== null && quote.id !== id)) return;
      newsKey = Math.max(newsKey, n.notificationId);
      if (!n.isRead) unreadIds.add(quote.id);
    });
    return { unreadIds, newsKey };
  }, [all, side, id]);
}

/** Called while a conversation is on the screen: no popup for it, and what is new in it counts as read. */
export const setOpenQuote = (side, id) => { openQuote = side ? `${side}:${id}` : ""; };

export const isQuoteOnScreen = (notification) => {
  const quote = quoteOf(notification);
  return Boolean(quote) && document.visibilityState === "visible" && openQuote === `${quote.side}:${quote.id}`;
};

export function markQuoteRead(side, id, token) {
  items
    .filter((n) => { const quote = quoteOf(n); return !n.isRead && quote?.side === side && quote.id === id; })
    .forEach((n) => { markNotificationRead(n, token).catch(() => {}); }); // stays unread in the bell
}
