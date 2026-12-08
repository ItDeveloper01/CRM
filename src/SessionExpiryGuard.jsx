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
// 4. [session-extension-limit] One login can be extended only a
//    limited number of times (server setting Jwt:MaxSessionExtensions,
//    default 2). The count travels inside the token ("ext" claim) and
//    the server enforces it. After the limit the user must log in
//    again from the login page. The last extension only lasts a few
//    minutes (Jwt:FinalExtensionMinutes, default 5) to save work; then
//    a 30-second logout clock is shown and the user is logged out.
//
// Mounted once in App.js while the user is logged in.
// =============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  Clock,
  GripVertical,
  Lock,
  LogOut,
  Maximize2,
  Minus,
  RefreshCw,
} from "lucide-react";
import config from "./config";
import { useGetSessionUser } from "./SessionContext";
import { COLORS } from "./Constants";

const WARN_BEFORE_MS = 5 * 60 * 1000;
const LOGIN_PATH = "/users/login";
const REFRESH_PATH = "/users/refresh-token";
// [session-extension-limit]
const RELOGIN_PATH = "/users/session-relogin";
const DEFAULT_MAX_EXTENSIONS = 2;
const LIMIT_CODE = "SESSION_EXTENSION_LIMIT";
// After the last extension: logout clock shown for the final 30 seconds.
const FINAL_LOGOUT_MS = 30 * 1000;

function getExtensionInfo(token) {
  const p = decodeJwtPayload(token) || {};
  const used = Number(p.ext) || 0;
  const max =
    p.ext_max != null && Number.isFinite(Number(p.ext_max))
      ? Number(p.ext_max)
      : DEFAULT_MAX_EXTENSIONS;
  const finalMinutes = Number(p.ext_final_min) || 5;
  return { used, max, left: Math.max(0, max - used), finalMinutes };
}

function isLimitError(err) {
  return err?.response?.status === 403 && err?.response?.data?.code === LIMIT_CODE;
}
// [/session-extension-limit]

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
  return (
    u.includes(LOGIN_PATH) || u.includes(REFRESH_PATH) || u.includes(RELOGIN_PATH)
  );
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

// Countdown as "4 min 05 sec" (or "25 sec" under a minute) so users can
// tell minutes from seconds. Units are drawn smaller than the numbers.
function Countdown({ ms }) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const unit = (text) => (
    <span className="ml-0.5 mr-1.5 text-[0.55em] font-semibold uppercase last:mr-0">
      {text}
    </span>
  );
  return (
    <span
      className="tabular-nums"
      aria-label={m ? `${m} minutes ${s} seconds` : `${s} seconds`}
    >
      {m > 0 && (
        <>
          {m}
          {unit("min")}
        </>
      )}
      {m > 0 ? String(s).padStart(2, "0") : s}
      {unit("sec")}
    </span>
  );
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
  // [session-extension-limit]
  const [limitReached, setLimitReached] = useState(false);
  const [dismissedToken, setDismissedToken] = useState(null);
  const [logoutAt, setLogoutAt] = useState(null); // time of automatic logout
  // [draggable-banner] position ({x, y} or null = bottom-right corner)
  // and minimized state of the "save your work" reminder.
  const [bannerPos, setBannerPos] = useState(null);
  const [bannerMin, setBannerMin] = useState(false);
  const dragRef = useRef(null);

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
      setLimitReached(false);
      setLogoutAt(null);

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
      if (isLimitError(err)) {
        setLimitReached(true);
      } else if (err?.response?.status === 401) {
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
      // [session-extension-limit] sends the expired token so the server
      // can carry the extension count over and enforce the limit.
      const res = await axios.post(`${config.apiUrl}${RELOGIN_PATH}`, {
        userId,
        password,
        token: tokenRef.current,
      });
      if (!res?.data?.token) throw new Error("No token returned");
      applyNewToken(res.data.token);
    } catch (err) {
      if (isLimitError(err)) {
        setLimitReached(true);
        return;
      }
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.Message ||
          err?.response?.data?.error ||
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
  // Session state (computed every second)
  // ---------------------------------------------------------
  const expiresAt = token ? getLocalExpiry(token) : null;
  const remaining = expiresAt ? expiresAt - now : Infinity;

  // [session-extension-limit]
  // "Final mode": the last allowed extension is used up. The user only
  // gets a short window to save, then a 30-second logout clock.
  const ext = getExtensionInfo(token);
  const finalMode = !!token && (limitReached || ext.left <= 0);
  const enterLogoutClock =
    finalMode && (forcedExpired || remaining <= FINAL_LOGOUT_MS);

  // Fix the logout time once, when the 30-second clock starts. If the
  // tab was asleep past expiry, the user still sees the full 30 seconds.
  useEffect(() => {
    if (enterLogoutClock && logoutAt === null) {
      setLogoutAt(
        Date.now() +
          (remaining > 0 ? Math.min(remaining, FINAL_LOGOUT_MS) : FINAL_LOGOUT_MS)
      );
    }
  }, [enterLogoutClock, logoutAt, remaining]);

  // Log out automatically when the clock reaches zero.
  const logoutRef = useRef(handleLogout);
  logoutRef.current = handleLogout;
  useEffect(() => {
    if (logoutAt !== null && now >= logoutAt) {
      setLogoutAt(null);
      logoutRef.current();
    }
  }, [now, logoutAt]);
  // [/session-extension-limit]

  // [draggable-banner] drag the reminder away from buttons it covers.
  // Buttons inside it keep working; dragging starts anywhere else.
  const onBannerPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      offX: e.clientX - rect.left,
      offY: e.clientY - rect.top,
      w: rect.width,
      h: rect.height,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onBannerPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const maxX = Math.max(0, window.innerWidth - d.w);
    const maxY = Math.max(0, window.innerHeight - d.h);
    setBannerPos({
      x: Math.min(Math.max(0, e.clientX - d.offX), maxX),
      y: Math.min(Math.max(0, e.clientY - d.offY), maxY),
    });
  };

  const onBannerPointerUp = (e) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };
  // [/draggable-banner]

  // ---------------------------------------------------------
  // Render
  // ---------------------------------------------------------
  if (!token) return null;

  // Which screen to show
  let view = null;
  if (finalMode) {
    if (logoutAt !== null || enterLogoutClock) view = "logoutClock";
    else if (dismissedToken !== token) view = "finalSave";
    else view = "finalBanner"; // small, non-blocking reminder
  } else if (forcedExpired || remaining <= 0) {
    view = "expired";
  } else if (remaining <= WARN_BEFORE_MS) {
    view = "warning";
  }

  if (!view) return null;

  const roleColor = ROLE_COLORS[roleName.replace(/\s+/g, "").toLowerCase()] || COLORS.admin;

  // Small reminder while the user saves their work. Starts in the
  // bottom-right corner; it can be dragged anywhere or minimized so it
  // never hides a Save button. [draggable-banner]
  if (view === "finalBanner") {
    const timeLeft = (
      <strong className="tabular-nums" style={{ color: COLORS.opentext }}>
        <Countdown ms={remaining} />
      </strong>
    );
    const iconBtn =
      "flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-white/70 hover:text-slate-800";

    return (
      <div
        className="fixed flex cursor-move touch-none select-none items-center gap-2 rounded-lg border py-2 pl-1.5 pr-2 shadow-lg"
        style={{
          zIndex: 100000,
          backgroundColor: COLORS.yellowbg,
          borderColor: COLORS.yellowborder,
          ...(bannerPos
            ? {
                // keep it on screen if the window was resized after dragging
                left: Math.min(bannerPos.x, Math.max(0, window.innerWidth - 80)),
                top: Math.min(bannerPos.y, Math.max(0, window.innerHeight - 48)),
              }
            : { right: 16, bottom: 16 }),
        }}
        role="status"
        title="Drag to move"
        onPointerDown={onBannerPointerDown}
        onPointerMove={onBannerPointerMove}
        onPointerUp={onBannerPointerUp}
        onPointerCancel={onBannerPointerUp}
      >
        <GripVertical size={16} className="shrink-0 text-slate-400" />
        <Clock size={16} className="shrink-0" style={{ color: COLORS.opentext }} />

        {bannerMin ? (
          <div className="text-sm">{timeLeft}</div>
        ) : (
          <>
            <div className="text-sm text-slate-700">
              Save your work. Logging out in {timeLeft}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="ml-1 cursor-pointer rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
            >
              Log out now
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setBannerMin((m) => !m)}
          className={`${iconBtn} cursor-pointer`}
          title={bannerMin ? "Expand" : "Minimize"}
          aria-label={bannerMin ? "Expand reminder" : "Minimize reminder"}
        >
          {bannerMin ? <Maximize2 size={13} /> : <Minus size={14} />}
        </button>
      </div>
    );
  }

  const extensionsNote = (
    <p className="mt-3 text-xs text-slate-500">
      Session extensions left:{" "}
      <strong className="text-gray-800">
        {ext.left} of {ext.max}
      </strong>
      {ext.left === 1 && (
        <>
          {" "}
          (this is the last one: you will get {ext.finalMinutes} minutes to save
          your work, then you will be logged out)
        </>
      )}
    </p>
  );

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

  const countdownBox = (label, ms, danger) => (
    <div
      className="mt-4 rounded-lg border py-3 text-center"
      style={{
        backgroundColor: danger ? COLORS.redbg : COLORS.yellowbg,
        borderColor: danger ? COLORS.redborder : COLORS.yellowborder,
      }}
    >
      <div className="text-xs text-slate-600">{label}</div>
      <div
        className="mt-0.5 text-3xl font-bold tabular-nums leading-tight"
        style={{ color: danger ? COLORS.losttext : COLORS.opentext }}
      >
        <Countdown ms={ms} />
      </div>
    </div>
  );

  const HEADERS = {
    warning: { icon: <Clock size={20} />, title: "Your session is about to expire" },
    expired: { icon: <Lock size={20} />, title: "Your session has expired" },
    finalSave: { icon: <Clock size={20} />, title: "Save your work now" },
    logoutClock: { icon: <LogOut size={20} />, title: "Logging you out" },
  };
  const header = HEADERS[view];

  let body;
  if (view === "warning") {
    body = (
      <>
        {countdownBox("You will be logged out in", remaining, false)}
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Choose <strong className="text-gray-800">Stay signed in</strong> to keep
          working. Your unsaved changes will not be lost.
        </p>
        {extensionsNote}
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
    );
  } else if (view === "finalSave") {
    body = (
      <>
        {countdownBox("Time left to save your work", remaining, false)}
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Your session has been extended the maximum {ext.max} times and can't be
          extended again. Please <strong className="text-gray-800">save your work now</strong>.
          When the time runs out you will be logged out and will need to log in
          again from the login page.
        </p>
        {actions(
          <button
            type="button"
            onClick={() => setDismissedToken(token)}
            autoFocus
            className={primaryBtnClass}
          >
            OK, I'll save my work
          </button>
        )}
      </>
    );
  } else if (view === "logoutClock") {
    const left = logoutAt !== null ? logoutAt - now : Math.min(remaining, FINAL_LOGOUT_MS);
    body = (
      <>
        {countdownBox("You will be logged out in", left, true)}
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Your session has ended and can't be extended again. Please log in again
          from the login page to continue.
        </p>
        <div className="mt-5 flex justify-end border-t border-gray-100 pt-4">
          <button
            type="button"
            onClick={handleLogout}
            autoFocus
            className={primaryBtnClass}
          >
            <LogOut size={15} /> Log out now
          </button>
        </div>
      </>
    );
  } else {
    body = (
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
        {extensionsNote}
        {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
        {actions(
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            <Lock size={15} />
            {busy ? "Signing in..." : "Log in and continue"}
          </button>
        )}
      </form>
    );
  }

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
            {header.icon}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              Session
            </div>
            <h2 id="session-guard-title" className="text-lg font-bold leading-tight">
              {header.title}
            </h2>
          </div>
        </div>

        {/* Body */}
        <div className="p-5">
          {userCard}
          {body}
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
