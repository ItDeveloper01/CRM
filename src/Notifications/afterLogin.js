// Release V9 · Quote requests (2026-12-28): "Open in CRM" in an email opens a new tab, where the user logs in first.
// The page asked for is remembered for this tab and opened after the login.
const KEY = "openAfterLogin";
const PAGES = [/^\/MyQuoteRequests(\?lead=\d+)?$/i, /^\/OperationsQuote\/\d+$/i];

/** When the app is opened in a tab where nobody is logged in; not after a logout, when the next user may be another one. */
export const rememberOpenedPage = () => {
  const path = window.location.pathname + window.location.search;
  if (!sessionStorage.getItem("auth") && PAGES.some((page) => page.test(path))) sessionStorage.setItem(KEY, path);
};

/** The remembered page, once; else null */
export const takeRememberedPage = () => {
  const path = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return path;
};
