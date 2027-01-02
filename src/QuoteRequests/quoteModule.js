// Release V9 · Quote requests (2027-01-01): the quote feature on or off, switched on Admin > Email Configurations.
// Off: the lead form only emails the request for FIT Domestic, and the other screens of the feature are hidden.
import { useEffect, useSyncExternalStore } from "react";
import { getQuoteModule } from "../api/quoteRequestApi";

let state = { token: "", isOn: false, isLoading: true };
const listeners = new Set();
const change = (next) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getState = () => state;

/** Right after an admin switched it: follows in this tab at once, in others when the page is loaded again. */
export const setQuoteModule = (isOn) => change({ isOn, isLoading: false });

/** { isOn, isLoading }. Asked once for each login; off while loading or when it cannot be read. */
export function useQuoteModule(token) {
  const { isOn, isLoading } = useSyncExternalStore(subscribe, getState);
  useEffect(() => {
    if (!token || state.token === token) return;
    state = { ...state, token }; // a renewed login keeps what is shown: the switch is the same for everyone
    getQuoteModule(token)
      .then((result) => { if (state.token === token) setQuoteModule(Boolean(result?.isOn)); })
      .catch((error) => {
        console.error("The quote feature could not be checked", error);
        if (state.token === token) change({ token: "", isLoading: false }); // the next screen asks again
      });
  }, [token]);
  return { isOn, isLoading };
}
