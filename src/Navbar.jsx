import { useState, useRef, useEffect, useCallback } from "react";
import logo from "./logo.svg";
import { LogOut, Settings, User, Bell, Check, Menu } from "lucide-react";
import { useGetSessionUser } from "./SessionContext";
import { ErrorMessages } from "./Constants";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import config from "./config";
import { NOTIFICATION_COLORS } from "./Constants";
import UpdateLeadsModal from "./UpdateLeadsModal";
import { getEmptyLeadObj } from "./Model/LeadModel";
import SignalRService from "./SignalRService";
import NotificationPopups from "./Notifications/NotificationPopups";
import {
  addNotification, clearNotifications, isQuoteOnScreen, loadNotifications, markNotificationRead, quoteRoute, useNotifications,
} from "./Notifications/notificationStore";

const MAX_POPUPS = 3;
const REFRESH_MS = 120000; // also finds what could not be sent live

export default function Navbar({ auth, setAuth }) {

  const [open, setOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifications = useNotifications(); // Release V9 · shared with the quote screens
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const [popups, setPopups] = useState([]);
   const [modalOpen, setModalOpen] = useState(false);
   const [selectedLead, setSelectedLead] = useState(getEmptyLeadObj());
   const [viewMode, setViewMode] = useState("view"); // "view" or "edit"

  const dropdownRef = useRef(null);
  const notifRef = useRef(null);

  const { user: sessionUser, logout, setUser } = useGetSessionUser();
  const navigate = useNavigate();

  const storedUser = sessionStorage.getItem("loggedInUser");
  const loggedInUser = storedUser ? JSON.parse(storedUser) : null;

  const getLeadsForEditAsPerNotificationAPI = config.apiUrl + "/TempLead/GetLeadsAsPerNotification";
  const [profilePhotoSrc, setProfilePhotoSrc] = useState(null);

  useEffect(() => {
    const userId = loggedInUser?.user?.userId;

    if (!userId) {
        setProfilePhotoSrc(null);
        return;
    }

    const photoUrl =
        `${config.apiUrl}/Users/GetProfilePhoto?userId=${encodeURIComponent(userId)}&t=${Date.now()}`;

    setProfilePhotoSrc(photoUrl);

    const handlePhotoUpdate = (event) => {
        setProfilePhotoSrc(event.detail?.photoUrl || null);
    };

    window.addEventListener(
        "crm:profile-photo-updated",
        handlePhotoUpdate
    );

    return () => {
        window.removeEventListener(
            "crm:profile-photo-updated",
            handlePhotoUpdate
        );
    };

}, [loggedInUser?.user?.userId]);
  const initialLetter =
    loggedInUser?.user?.userId?.charAt(0).toUpperCase() || "G";

  // 🔹 Load Notifications
  // Release V9 · Live notifications: the bell follows by itself
  const userId = loggedInUser?.user?.userId;
  const token = sessionUser?.token || loggedInUser?.token;
  const tokenRef = useRef(token);
  tokenRef.current = token;

  useEffect(() => {
    if (!userId) return undefined;
    const load = () => loadNotifications(userId, tokenRef.current);
    const loadWhenVisible = () => { if (document.visibilityState === "visible") load(); };
    const onArrived = (notification) => {
      if (addNotification(notification) && !isQuoteOnScreen(notification)) {
        setPopups((shown) => [notification, ...shown].slice(0, MAX_POPUPS));
      }
    };
    load();
    SignalRService.safeOn("ReceiveNotification", onArrived);
    const stopListening = SignalRService.onConnected(load); // what arrived while the connection was lost
    document.addEventListener("visibilitychange", loadWhenVisible);
    const timer = setInterval(loadWhenVisible, REFRESH_MS);
    return () => {
      SignalRService.safeOff("ReceiveNotification", onArrived);
      stopListening();
      document.removeEventListener("visibilitychange", loadWhenVisible);
      clearInterval(timer);
      clearNotifications(); // the next user of this tab may be another one
    };
  }, [userId]);

  const closePopup = useCallback((notification) => setPopups((shown) => shown.filter((n) => n !== notification)), []);

  const openPopup = (notification) => {
    closePopup(notification);
    leadDeatilsClicked(notification);
  };

const leadDeatilsClicked = (notification) => {
  // Release V9 · a quote request opens its conversation, not the lead form
  const route = quoteRoute(notification);
  if (route) {
    markNotificationRead(notification, tokenRef.current).catch(() => {}); // stays unread in the bell
    setNotifOpen(false);
    navigate(route);
    return;
  }
  if (notification.leadID) {
    markAsRead(notification);
    
    switch(notification.notificationType) {
    
      case "LeadTransfer":
    
      fetchLeadForEdit(notification);
    
      break;
    
      default:
        //navigate(`/LeadDetails/${notification.leadID}`);
    }
  }
};

  // 🔹 Mark Single Notification As Read
  const markAsRead = async (notification) => {

    if (notification.isRead) return;

    try {
      await markNotificationRead(notification, tokenRef.current);

      if (notification.leadID) {

        fetchLeadForEdit(notification);
       // navigate(`/LeadDetails/${notification.leadID}`);
       
      }

    } catch (err) {
      console.error("Error marking notification as read", err);
    }
  };

 const fetchLeadForEdit = async (notification) => {
  try {
    // Sending entire notification object
    const res = await axios.post(
      getLeadsForEditAsPerNotificationAPI,
      notification, // send entire object in body
      {
        headers: {
          Authorization: `Bearer ${tokenRef.current}`
        }
      }
    );

    const leadData = res.data;
    setSelectedLead(leadData);

     console.log("Lead data fetched for edit:", leadData);

     if(leadData.categoryStatus==1)
      setViewMode("edit");
    else
      setViewMode("view");
             
    setModalOpen(true);

    console.log("View mode set to:", viewMode);
    // Open modal with lead data
    //UpdateLeadsModal.open(notification.leadID, leadData);

  } catch (err) {
    console.error("Error fetching lead for edit", err);
  }
};

  // 🔹 Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleProfile = () => {
    navigate("/ProfileDisplay", {
      state: { user: loggedInUser.user }
    });
    setOpen(false);
  };

  const handleLogout = async () => {
    try {
      logout();
      await fetch("/api/logout", { method: "POST" });
    } catch (error) {
      console.error(ErrorMessages.LOGOUT_API_FAILED, error);
    }

    sessionStorage.removeItem("auth");
    setUser({ isLoggedIn: false, role: null, user: null });
    navigate("/login");
  };

  return (
    <header className="h-14 md:h-16 bg-white shadow flex items-center justify-between px-3 md:px-4 relative shrink-0">

      <div className="flex items-center gap-2">
        {/* Phones: the sidebar is hidden, this button opens it (Release V8) */}
        <button
          type="button"
          className="md:hidden -ml-1 p-2 rounded-lg text-gray-700 hover:bg-gray-100"
          onClick={() => window.dispatchEvent(new Event("crm:open-sidebar"))}
          aria-label="Open menu"
        >
          <Menu size={22} />
        </button>
        <img src={logo} alt="Logo" className="h-8 md:h-10 w-auto" />
      </div>

      <div className="flex items-center gap-4 md:gap-6 relative">

        {/* 🔔 Notifications */}
        <div className="relative" ref={notifRef}>
          <div
            className="cursor-pointer relative"
            onClick={() => setNotifOpen(!notifOpen)}
          >
            <Bell size={22} aria-label={`Notifications, ${unreadCount} unread`} />

            {unreadCount > 0 && (
              <span
                className={`absolute -top-2 -right-2 text-xs px-1 rounded-full ${NOTIFICATION_COLORS.badgeBackground} ${NOTIFICATION_COLORS.badgeText}`}
              >
                {unreadCount}
              </span>
            )}
          </div>

          {notifOpen && (
            <div className="absolute right-0 mt-3 w-80 max-w-[calc(100vw-1.5rem)] bg-white border rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto">

              {notifications.length === 0 ? (
                <div className="p-3 text-sm text-gray-500">
                  No notifications
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.notificationId}
                    onClick={() => leadDeatilsClicked(n)}
                    className={`p-3 border-b cursor-pointer flex justify-between items-start transition-all duration-200
                      ${!n.isRead
                        ? `${NOTIFICATION_COLORS.unreadBackground} border-l-4 ${NOTIFICATION_COLORS.unreadBorder} font-medium`
                        : `${NOTIFICATION_COLORS.readBackground} ${NOTIFICATION_COLORS.readText}`}
                      ${NOTIFICATION_COLORS.hover}`}
                  >
                    <div>
                      <div className="text-sm">
                        {n.title}
                      </div>
                      <div className="text-xs">
                        {n.message}
                      </div>
                    </div>

                    {n.isRead && (
                      <Check size={14} className={`${NOTIFICATION_COLORS.tickColor} mt-1`} />
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

       
       
{/* 👤 Avatar */}
<div className="flex items-center gap-4 relative" ref={dropdownRef}>
  <span className="font-medium hidden sm:block">
    {loggedInUser?.user?.userObj?.firstName || "Guest"}
  </span>

  <div
    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center cursor-pointer hover:opacity-90"
    onClick={() => setOpen(!open)}
    style={{
      backgroundColor: !profilePhotoSrc ? "#3b82f6" : "transparent"
    }}
  >
    {profilePhotoSrc ? (
      <img
        src={profilePhotoSrc}
        alt="User Avatar"
        className="w-full h-full object-cover"
        onError={() => setProfilePhotoSrc(null)}
      />
    ) : (
      <span className="text-white font-bold">
        {initialLetter}
      </span>
    )}
  </div>

  {open && (
    <div className="absolute right-0 top-14 w-48 bg-white border rounded-lg shadow-lg z-50">
      <button
        className="flex items-center gap-2 w-full px-4 py-2 hover:bg-gray-100"
        onClick={handleProfile}
      >
        <User size={18} /> Profile
      </button>

      <button className="flex items-center gap-2 w-full px-4 py-2 hover:bg-gray-100">
        <Settings size={18} /> Settings
      </button>

      <button
        onClick={handleLogout}
        className="flex items-center gap-2 w-full px-4 py-2 text-red-600 hover:bg-red-100"
      >
        <LogOut size={18} /> Logout
      </button>
    </div>
  )}
</div>

      </div>

      <NotificationPopups popups={popups} onOpen={openPopup} onClose={closePopup} />

      <UpdateLeadsModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        lead={selectedLead}
        // readOnly={readOnly}
        mode={viewMode}              // you can write {mode} alson at view place
      />
    </header>

    
  );
}
