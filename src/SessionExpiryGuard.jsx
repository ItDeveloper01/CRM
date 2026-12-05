// =============================================================
// SessionExpiryGuard
// -------------------------------------------------------------
// Keeps users from losing unsaved work when their login (JWT)
// expires:
//
// 1. 5 minutes before the token expires, shows a warning with a
//    countdown and a "Stay signed in" button (calls
//    POST /users/refresh-token for a new token).
// 2. When the token has expired, shows a password popup ON TOP of
//    the current page. Logging in there swaps in the new token
//    without navigating away, so form data stays in place.
// 3. Any axios call that fails with 401 opens the same popup and
//    is retried automatically after the user logs in again, so a
//    "Submit" clicked after expiry still goes through.
//
// Mounted once in App.js while the user is logged in.
// =============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Clock, Lock, LogOut, RefreshCw } from "lucide-react";
import config from "./config";
import { useGetSessionUser } from "./SessionContext";
import { COLORS } from "./Constants";

const WARN_BEFORE_MS = 5 * 60 * 1000;
const LOGIN_PATH = "/users/login";
const REFRESH_PATH = "/users/refresh-token";

// token -> local time (ms, browser clock) at which it expires
const expiryCache = new Map();

function decodeJwtPayload(token) {
  try {
    const part = token.split(".")[1];
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

// Expiry = time we first saw the token + its lifetime (exp - iat).
// This works even if the user's PC clock differs from the server's.
function getLocalExpiry(token) {
  if (!token) return null;
  if (expiryCache.has(token)) return expiryCache.get(token);

  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return null;

  const issuedAt = payload.iat ?? payload.nbf;
  const expiresAt = issuedAt
    ? Date.now() + (payload.exp - issuedAt) * 1000
    : payload.exp * 1000;

  expiryCache.set(token, expiresAt);
  return expiresAt;
}

function isAuthRequest(url = "") {
  const u = url.toLowerCase();
  return u.includes(LOGIN_PATH) || u.includes(REFRESH_PATH);
}

function getAuthHeader(cfg) {
  const h = cfg?.headers;
  if (!h) return undefined;
  return typeof h.get === "function"
    ? h.get("Authorization")
    : h.Authorization || h.authorization;
}

function setAuthHeader(cfg, token) {
  const value = `Bearer ${token}`;
  if (typeof cfg.headers?.set === "function") {
    cfg.headers.set("Authorization", value);
  } else {
    cfg.headers = { ...(cfg.headers || {}), Authorization: value };
  }
}

function hasBearer(cfg) {
  const v = getAuthHeader(cfg);
  return typeof v === "string" && v.startsWith("Bearer ");
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function SessionExpiryGuard() {
  const { user, setUser, logout } = useGetSessionUser();

  const token = user?.isLoggedIn ? user.token : null;
  const userId = user?.user?.id || user?.user?.userId || "";

  // Display details of the user logged in on this tab
  const u = user?.user || {};
  const fullName =
    [u.userObj?.firstName, u.userObj?.lastName].filter(Boolean).join(" ") ||
    u.fName ||
    u.name ||
    userId;
  const roleName = typeof u.role === "string" ? u.role : "";
  const photo = u.photoBase64 || u.userObj?.photoBase64 || null;
  const initials =
    fullName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("") || "?";

  const [now, setNow] = useState(Date.now());
  const [forcedExpired, setForcedExpired] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const tokenRef = useRef(token);
  tokenRef.current = token || tokenRef.current;

  // Requests waiting for the user to log in again.
  const pendingRef = useRef(null);

  // ---------------------------------------------------------
  // Swap in a new token everywhere
  // ---------------------------------------------------------
  const applyNewToken = useCallback(
    (newToken) => {
      getLocalExpiry(newToken);
      tokenRef.current = newToken;

      setUser((prev) => ({ ...prev, token: newToken }));

      try {
        const saved = JSON.parse(sessionStorage.getItem("loggedInUser"));
        if (saved) {
          saved.token = newToken;
          sessionStorage.setItem("loggedInUser", JSON.stringify(saved));
        }
      } catch {
        // ignore malformed storage
      }

      setForcedExpired(false);
      setPassword("");
      setError("");

      if (pendingRef.current) {
        pendingRef.current.resolve(newToken);
        pendingRef.current = null;
      }
    },
    [setUser]
  );

  // Returns a promise that resolves with the new token once the
  // user has logged in again, or rejects if they log out instead.
  const waitForRelogin = useCallback(() => {
    if (!pendingRef.current) {
      let resolve, reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      pendingRef.current = { promise, resolve, reject };
    }
    setForcedExpired(true);
    return pendingRef.current.promise;
  }, []);

  // ---------------------------------------------------------
  // Axios interceptors (installed once)
  // ---------------------------------------------------------
  useEffect(() => {
    // Always send the latest token, even from screens that
    // captured an older one.
    const reqId = axios.interceptors.request.use((cfg) => {
      if (tokenRef.current && hasBearer(cfg) && !isAuthRequest(cfg.url)) {
        setAuthHeader(cfg, tokenRef.current);
      }
      return cfg;
    });

    // On 401: ask the user to log in again, then retry the call.
    const resId = axios.interceptors.response.use(
      (res) => res,
      async (error) => {
        const cfg = error?.config;

        if (
          error?.response?.status !== 401 ||
          !cfg ||
          cfg.__sessionRetried ||
          isAuthRequest(cfg.url) ||
          !hasBearer(cfg)
        ) {
          return Promise.reject(error);
        }

        try {
          const newToken = await waitForRelogin();
          cfg.__sessionRetried = true;
          setAuthHeader(cfg, newToken);
          return axios(cfg);
        } catch {
          return Promise.reject(error);
        }
      }
    );

    return () => {
      axios.interceptors.request.eject(reqId);
      axios.interceptors.response.eject(resId);

      if (pendingRef.current) {
        pendingRef.current.reject(new Error("Session ended"));
        pendingRef.current = null;
      }
    };
  }, [waitForRelogin]);

  // ---------------------------------------------------------
  // 1-second clock for the countdown
  // ---------------------------------------------------------
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    const onVisible = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // ---------------------------------------------------------
  // Actions
  // ---------------------------------------------------------
  const handleStaySignedIn = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await axios.post(`${config.apiUrl}${REFRESH_PATH}`, null, {
        headers: { Authorization: `Bearer ${tokenRef.current}` },
      });
      if (!res?.data?.token) throw new Error("No token returned");
      applyNewToken(res.data.token);
    } catch (err) {
      if (err?.response?.status === 401) {
        setForcedExpired(true);
      } else {
        setError("Could not extend your session. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRelogin = async (e) => {
    e.preventDefault();
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await axios.post(`${config.apiUrl}${LOGIN_PATH}`, {
        userId,
        password,
      });
      if (!res?.data?.token) throw new Error("No token returned");
      applyNewToken(res.data.token);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.Message ||
          "Login failed. Please check your password."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    if (pendingRef.current) {
      pendingRef.current.reject(new Error("User logged out"));
      pendingRef.current = null;
    }
    setForcedExpired(false);
    logout();
  };

  // ---------------------------------------------------------
  // Render
  // ---------------------------------------------------------
  if (!token) return null;

  const expiresAt = getLocalExpiry(token);
  const remaining = expiresAt ? expiresAt - now : Infinity;

  const showExpired = forcedExpired || remaining <= 0;
  const showWarning = !showExpired && remaining <= WARN_BEFORE_MS;

  if (!showExpired && !showWarning) return null;

  const roleColor = ROLE_COLORS[roleName.replace(/\s+/g, "").toLowerCase()] || COLORS.admin;

  const userCard = (
    <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
      {photo ? (
        <img
          src={`data:image/${u.photoMimeType || "jpeg"};base64,${photo}`}
          alt=""
          className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white shadow"
        />
      ) : (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white ring-2 ring-white shadow">
          {initials}
        </div>
      )}
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-gray-900">{fullName}</div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
          <span className="truncate">{userId}</span>
          {roleName && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
              style={{ backgroundColor: roleColor }}
            >
              {roleName}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  const actions = (primary) => (
    <div className="mt-5 flex justify-end gap-2 border-t border-gray-100 pt-4">
      <button
        type="button"
        onClick={handleLogout}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogOut size={15} /> Log out
      </button>
      {primary}
    </div>
  );

  const primaryBtnClass =
    "inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300";

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/40 p-4"
      style={{ zIndex: 100000 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-guard-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center gap-3 bg-blue-600 px-5 py-4 text-white">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
            {showWarning ? <Clock size={20} /> : <Lock size={20} />}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              Session
            </div>
            <h2 id="session-guard-title" className="text-lg font-bold leading-tight">
              {showWarning ? "Your session is about to expire" : "Your session has expired"}
            </h2>
          </div>
        </div>

        {/* Body */}
        <div className="p-5">
          {userCard}

          {showWarning ? (
            <>
              <div
                className="mt-4 rounded-lg border py-3 text-center"
                style={{ backgroundColor: COLORS.yellowbg, borderColor: COLORS.yellowborder }}
              >
                <div className="text-xs text-slate-600">You will be logged out in</div>
                <div
                  className="mt-0.5 text-3xl font-bold tabular-nums leading-tight"
                  style={{ color: COLORS.opentext }}
                >
                  {formatCountdown(remaining)}
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Choose <strong className="text-gray-800">Stay signed in</strong> to keep
                working. Your unsaved changes will not be lost.
              </p>
              {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
              {actions(
                <button
                  type="button"
                  onClick={handleStaySignedIn}
                  disabled={busy}
                  autoFocus
                  className={primaryBtnClass}
                >
                  <RefreshCw size={15} />
                  {busy ? "Please wait..." : "Stay signed in"}
                </button>
              )}
            </>
          ) : (
            <form onSubmit={handleRelogin}>
              <div
                className="mt-4 rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: COLORS.redbg,
                  borderColor: COLORS.redborder,
                  color: COLORS.losttext,
                }}
              >
                For your security you were signed out.
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Enter your password to continue. You will stay on this page and
                anything you have filled in will be kept.
              </p>
              <label
                htmlFor="session-guard-password"
                className="mt-4 mb-1 block text-sm font-medium text-gray-700"
              >
                Password
              </label>
              <input
                id="session-guard-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                autoComplete="current-password"
                placeholder="Enter your password"
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
              {actions(
                <button type="submit" disabled={busy} className={primaryBtnClass}>
                  <Lock size={15} />
                  {busy ? "Signing in..." : "Log in and continue"}
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// Role badge colours, same as the rest of the CRM (Constants.js)
const ROLE_COLORS = {
  superadmin: COLORS.superadmin,
  admin: COLORS.admin,
  hod: COLORS.hod,
  manager: COLORS.manager,
  user: COLORS.user,
};
