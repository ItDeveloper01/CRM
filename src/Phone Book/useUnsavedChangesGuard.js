// Release V8 (2026-12-24): asks before the user leaves the page with unsaved changes.
// The CRM uses BrowserRouter, where react-router's useBlocker does not work, so this hook covers:
//   - menu links and navigate(): the router's push / replace is held until the user answers
//   - browser Back / Forward: the page is put back first, then the user is asked
//   - refresh, closing the tab: the browser shows its own message (its text cannot be changed)
// Going to /login (log out, session ended) is never held.
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { UNSAFE_NavigationContext as NavigationContext } from "react-router-dom";

const currentIndex = () => window.history.state?.idx ?? 0;
const pathOf = (to) => (typeof to === "string" ? to.split(/[?#]/)[0] : to?.pathname) || window.location.pathname;

export default function useUnsavedChangesGuard(hasUnsavedChanges) {
  const navigator = useContext(NavigationContext)?.navigator;
  const [isAsking, setIsAsking] = useState(false);
  const continueRef = useRef(null); // what the user wanted to do, run when they choose to leave

  const ask = useCallback((onLeave) => {
    continueRef.current = onLeave;
    setIsAsking(true);
  }, []);

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;

    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    if (!navigator) return () => window.removeEventListener("beforeunload", onBeforeUnload);

    const pagePath = window.location.pathname;
    let pageIndex = currentIndex();
    let isPuttingBack = false;
    let isLeaving = false;

    const original = { push: navigator.push, replace: navigator.replace };
    const hold = (go) => (to, ...rest) => {
      const path = pathOf(to);
      if (isLeaving || path === pagePath || path === "/login") {
        go(to, ...rest);
        pageIndex = currentIndex();
        return;
      }
      ask(() => {
        isLeaving = true;
        go(to, ...rest);
      });
    };
    const held = { push: hold(original.push), replace: hold(original.replace) };
    Object.assign(navigator, held);

    // capture: runs before the router's own popstate listener
    const onPopState = (event) => {
      if (isPuttingBack) {
        isPuttingBack = false;
        event.stopImmediatePropagation();
        return;
      }
      if (isLeaving) return;
      const steps = currentIndex() - pageIndex;
      if (window.location.pathname === pagePath || steps === 0) {
        pageIndex = currentIndex();
        return;
      }
      event.stopImmediatePropagation();
      isPuttingBack = true;
      window.history.go(-steps);
      ask(() => {
        isLeaving = true;
        window.history.go(steps);
      });
    };
    window.addEventListener("popstate", onPopState, true);

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState, true);
      if (navigator.push === held.push) navigator.push = original.push;
      if (navigator.replace === held.replace) navigator.replace = original.replace;
    };
  }, [hasUnsavedChanges, navigator, ask]);

  const stay = () => {
    continueRef.current = null;
    setIsAsking(false);
  };
  const leave = () => {
    const onLeave = continueRef.current;
    stay();
    onLeave?.();
  };
  // for exits inside the page (another contact, Add contact again): asks only when something is unsaved
  const askBefore = (action) => (hasUnsavedChanges ? ask(action) : action());

  return { isAsking, stay, leave, askBefore };
}
