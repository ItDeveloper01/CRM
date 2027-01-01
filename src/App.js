import React, {
  useEffect
} from 'react';

import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate
} from 'react-router-dom';

import Leads from './Leads';
import Login from './Login';
import Layout from './Layout';
import NewCustomerInfo from './NewCustomerInfo';
import Users from './Users';
import LeadsGeneration from './LeadsGeneration';
import UserCreate from './UserCreate';
import AdminRoute from './AdminRoute';
import UserDashboardTemp from './UserDashboardTemp';
import LeadsUpdateForms from "./LeadsUpdateForms";
import { useGetSessionUser } from "./SessionContext";
import ProfileDisplay from './ProfileDisplay';
import SMTPForm from './SMTPForm';
import LeadAnalytics from './LeadAnalytics';

import { NotificationProvider } from "./Notification";

import { GlobalDebug } from './Remove-Console';
import AppreciationBannerAdmin from './AppreciationBannerAdmin';
import ManagerAnalytics from './ManagerAnalytics';
import ManagerTeamAnalytics from './ManagerTeamAnalytics';
import ManagerAnalyticBoard from './ManagerAnlayticBoard';
import OLAPDashboardTabs from './OLAPScreens/OLAPDashboardTabs';
import SignalRService from './SignalRService';

import DashboardWrapper from './Dashboard/DashboardCommonComponents/DashboardWrapper';
import RoleMenuMapping from './RBACSystemScreens/RoleMenuMapping';

import { ContextProvider } from "./RBACSystemScreens/ContextContext";
import ContextWrapper from "./RBACSystemScreens/ContextWrapper";

import MasterSettings from './MasterSettingsBoard';
import TravelAgencyItineraryManager from './Operations/Itinerary/ItineraryManager';
import AnalyticsBoardWrapper from './MyTeamAnalyticsBoard/AnalyticsBoardWrapper';
import NotificationConfiguration from './NotificationConfigurationsScreens/NotificationConfiguration';
import AddressManager from './AddressManager';
import PhoneBook from './PhoneBook';
import PhoneBookRevamp from './Phone Book/PhoneBookRevamp';
import SessionExpiryGuard from './SessionExpiryGuard';
import { rememberOpenedPage } from './Notifications/afterLogin';
import QuoteModuleOnly from './QuoteRequests/QuoteModuleOnly';

// Loaded on demand: the email editor (Jodit) is large and only admins use it.
const MyQuoteRequests = React.lazy(() => import('./QuoteRequests/MyQuoteRequests')); // Release V9 · FIT quote requests
const OperationsQuotePage = React.lazy(() => import('./OperationsQuotes/OperationsQuotePage')); // Release V9 · one request, from a notification or email
const EmailCommunication = React.lazy(() => import('./EmailCommunicationScreens/EmailCommunication'));
const PermissionMapping = React.lazy(() => import('./RBACSystemScreens/PermissionMapping')); // Release V8
const CallOutreach = React.lazy(() => import('./CallOutreach/CallOutreach')); // Release V8 · Call Outreach
const CallOutreachMyCalls = React.lazy(() => import('./CallOutreach/MyCalls')); // Release V8 · Call Outreach: staff calls
const OutreachReport = React.lazy(() => import('./CallOutreach/OutreachReport')); // Release V8 · Call Outreach: report
const OutreachBatchDetail = React.lazy(() => import('./CallOutreach/OutreachDetail').then((m) => ({ default: m.OutreachBatchDetail })));
const OutreachStaffDetail = React.lazy(() => import('./CallOutreach/OutreachDetail').then((m) => ({ default: m.OutreachStaffDetail })));
const OutreachResultsDetail = React.lazy(() => import('./CallOutreach/OutreachDetail').then((m) => ({ default: m.OutreachResultsDetail })));


const BYPASS_CONTEXT_WRAPPER = true;

rememberOpenedPage(); // Release V9 · a quote opened from an email is shown after the login

const ContextShell = ({ children }) => {
  if (BYPASS_CONTEXT_WRAPPER) {
    return <>{children}</>;
  }

  return (
    <ContextProvider>
      {children}
    </ContextProvider>
  );
};

export default function App() {

  const {
    user,
    setUser,
    menu,
  } = useGetSessionUser();


  /**
   * @REMOVE_CONSOLES
   * // remove the working of console logs
   * // remove any accidental use of console logs
   */

  useEffect(() => {

    (process.env.NODE_ENV === "production" ||
      process.env.REACT_APP_ENV === "STAGING") &&
      GlobalDebug(false);

  }, []);


  // =========================================================
  // 🔔 Notification for specific user
  // =========================================================

  const handleNotification = (msg) => {
    console.log("🔔 ReceiveNotification:", msg);
  };


  // =========================================================
  // 📢 Notification broadcast
  // =========================================================

  const handleNotificationForAll = (msg) => {
    console.log("📢 ReceiveNotificationForAll:", msg);
  };


  // =========================================================
  // 🗑 Delete notification
  // =========================================================

  const handleDeleteNotification = (msg) => {
    console.log("🗑 DeleteNotification:", msg);
  };


  // =========================================================
  // 👏 Appreciation received
  // =========================================================

  const handleAppreciation = (msg) => {
    console.log("👏 ReceiveAppreciation:", msg);
  };


  // =========================================================
  // 🗑 Appreciation removed
  // =========================================================

  const handleDeleteAppreciation = (msg) => {
    console.log("🗑 DeleteAppreciation:", msg);
  };


  // =========================================================
  // 📦 Lead transferred
  // =========================================================

  const handleLeadTransfer = (dto) => {
    console.log("📦 transferredleaddto:", dto);
  };


  // =========================================================
  // 🌍 REGISTER ALL HANDLERS
  // =========================================================

  const registerHandlers = () => {

    console.log("🌍 Registering global SignalR handlers");

    SignalRService.safeOn(
      "ReceiveNotification",
      handleNotification
    );

    // SignalRService.safeOn(
    //   "ReceiveNotificationForAll",
    //   handleNotificationForAll
    // );

    // SignalRService.safeOn(
    //   "DeleteNotification",
    //   handleDeleteNotification
    // );

    SignalRService.safeOn(
      "ReceiveAppreciation",
      handleAppreciation
    );

    SignalRService.safeOn(
      "DeleteAppreciation",
      handleDeleteAppreciation
    );

    SignalRService.safeOn(
      "transferredleaddto",
      handleLeadTransfer
    );
  };


  // =========================================================
  // 🛑 DEREGISTER ALL HANDLERS
  // =========================================================

  const deregisterHandlers = () => {

    console.log("🌍 Removing global SignalR handlers");

    SignalRService.safeOff(
      "ReceiveNotification",
      handleNotification
    );

    // SignalRService.safeOff(
    //   "ReceiveNotificationForAll",
    //   handleNotificationForAll
    // );

    // SignalRService.safeOff(
    //   "DeleteNotification",
    //   handleDeleteNotification
    // );

    SignalRService.safeOff(
      "ReceiveAppreciation",
      handleAppreciation
    );

    SignalRService.safeOff(
      "DeleteAppreciation",
      handleDeleteAppreciation
    );

    SignalRService.safeOff(
      "transferredleaddto",
      handleLeadTransfer
    );
  };


  // =========================================================
  // SIGNALR
  // =========================================================

  // Release V9 · Live notifications: connected while a user is logged in, with that user's current login
  const liveUserId = user?.isLoggedIn ? user.user?.userId : null;
  useEffect(() => {
    if (!liveUserId) return undefined;
    SignalRService.start(() => JSON.parse(sessionStorage.getItem("loggedInUser") || "null")?.token || "");
    return () => { SignalRService.stop(); };
  }, [liveUserId]);


  // =========================================================
  // RENDER
  // =========================================================

  return (

    <NotificationProvider>

      {/* Session expiry warning + re-login popup (keeps form data) */}
      {user?.isLoggedIn && <SessionExpiryGuard />}

      {/* =====================================================
          Router
          ===================================================== */}

      <Router>

        {/* ===================================================
            IMPORTANT:
            ContextProvider MUST be INSIDE Router
            because ContextContext uses useNavigate()
            =================================================== */}

        <ContextShell>

          <Routes>

            {/* =================================================
                AUTHENTICATED USER
                ================================================= */}

            {user && user.isLoggedIn ? (

              <>

                {/* =============================================
                    APPLICATION LAYOUT
                    ============================================= */}

                <Route
                  element={
                    <Layout
                      auth={user}
                      setAuth={setUser}
                    />
                  }
                >

                  <Route
                    path='/'
                    element={
                        <Navigate
                        to={BYPASS_CONTEXT_WRAPPER ? "/dashboard" : "/context"}
                        replace
                      />
                    }
                  />

                  {/* =========================================
                      CONTEXT RESOLVER
                      ========================================= */}

                  <Route
                    path="/context"
                    element={
                      BYPASS_CONTEXT_WRAPPER
                        ? <Navigate to="/dashboard" replace />
                        : <ContextWrapper />
                    }
                  />

                  {/* =========================================
                      DASHBOARD
                      ========================================= */}

                  <Route
                    path='/dashboard'
                    element={<DashboardWrapper />}
                  />

                  <Route
                    path="/access-denied"
                    element={
                      <div className="flex min-h-screen items-center justify-center">
                        <div className="text-center">
                          <h1 className="text-2xl font-semibold text-gray-800">
                            Access Denied
                          </h1>

                          <p className="mt-2 text-gray-500">
                            You do not have access to any menu in this context.
                          </p>
                        </div>
                      </div>
                    }
                  />


                  {/* =========================================
                      LEADS
                      ========================================= */}

                  <Route
                    path='/leads'
                    element={<Leads />}
                  />


                  {/* =========================================
                      NEW CUSTOMER
                      ========================================= */}

                  <Route
                    path='/NewCustomer'
                    element={<NewCustomerInfo />}
                  />


                  {/* =========================================
                      LEAD GENERATION
                      ========================================= */}

                  <Route
                    path='/LeadsGeneration'
                    element={<LeadsGeneration />}
                  />


                  {/* =========================================
                      UPDATE LEADS
                      ========================================= */}

                  {/*
                  <Route
                    path="/updateLeads/:id"
                    element={<LeadsUpdateForms />}
                  />
                  */}


                  {/* =========================================
                      LEAD ANALYTICS
                      ========================================= */}

                  <Route
                    path='/LeadsAnalytics'
                    element={<LeadAnalytics />}
                  />

                  <Route
                    path='/teamStatistics/LeadsAnalytics'
                    element={<LeadAnalytics />}
                  />


                  {/* =========================================
                      APPRECIATION
                      ========================================= */}

                  <Route
                    path='/appreciation'
                    element={<AppreciationBannerAdmin />}
                  />


                  {/* =========================================
                      MANAGER ANALYTICS
                      ========================================= */}

                  <Route
                    path='/teamStatistics/managerAnalytics'
                    element={<ManagerAnalytics />}
                  />

                  <Route
                    path='/teamStatistics/managerIndividualAnalytics'
                    element={<ManagerTeamAnalytics />}
                  />

                  <Route
                    path='/teamStatistics/managerAnalyticBoard'
                    element={<AnalyticsBoardWrapper />}
                  />


                  {/* =========================================
                      BUSINESS ANALYSIS
                      ========================================= */}

                  <Route
                    path='/businessAnalysis'
                    element={<OLAPDashboardTabs />}
                  />


                  {/* =========================================
                      MASTER SETTINGS
                      ========================================= */}

                  <Route
                    path='/masterSettings'
                    element={<MasterSettings />}
                  />


                  {/* =========================================
                      ITINERARY MANAGER
                      ========================================= */}

                  <Route
                    path='/operations/ItineraryManager'
                    element={<TravelAgencyItineraryManager />}
                  />


                  {/* =========================================
                      DASHBOARD V2
                      ========================================= */}

                  <Route
                    path='/DashboardV2'
                    element={<UserDashboardTemp />}
                  />


                  {/* =========================================
                      ROLE MENU MAPPING
                      ========================================= */}

                  <Route
                    path='/RBAC/RoleMenuMappings'
                    element={<RoleMenuMapping />}
                  />

                    {/* =========================================
                      Notification Configuration
                      ========================================= */}

                  <Route
                    path='/NotificationConfiguration'
                    element={<NotificationConfiguration />}
                  />

                  {/* =========================================
                      Permission Mapping (Administration, Release V8)
                      ========================================= */}

                  <Route
                    path='/RBAC/PermissionMapping'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading Permission Mapping...</div>}>
                        <PermissionMapping />
                      </React.Suspense>
                    }
                  />

                  {/* =========================================
                      Email Communication (Administration)
                      ========================================= */}

                  <Route
                    path='/EmailCommunication'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading Email Communication...</div>}>
                        <EmailCommunication />
                      </React.Suspense>
                    }
                  />

                  {/* =========================================
                      My quote requests (Release V9; opened from the dashboard)
                      ========================================= */}

                  <Route
                    path='/MyQuoteRequests'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading your quote requests...</div>}>
                        <QuoteModuleOnly><MyQuoteRequests /></QuoteModuleOnly>
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/OperationsQuote/:id'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading the quote request...</div>}>
                        <QuoteModuleOnly><OperationsQuotePage /></QuoteModuleOnly>
                      </React.Suspense>
                    }
                  />

                  {/* ==================================================
                        Phone Book 
                  ================================================= */}
                  <Route
                    path='/PhoneBook'
                    // element={<AddressManager />}
                     element={<PhoneBookRevamp />}
                  />
                  <Route
                    path='/PhoneBookRevamp'
                    element={<PhoneBookRevamp />}
                  />

                  {/* ==================================================
                        Call Outreach (Release V8; each API call checks
                        the CallOutreach permission)
                  ================================================= */}
                  {/* Assign Contacts: its own menu under Call Outreach. /CallOutreach (the parent) opens it too. */}
                  <Route
                    path='/CallOutreach/Assign'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading Call Outreach...</div>}>
                        <CallOutreach />
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/CallOutreach'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading Call Outreach...</div>}>
                        <CallOutreach />
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/CallOutreach/MyCalls'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
                        <CallOutreachMyCalls />
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/CallOutreach/Report'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
                        <OutreachReport />
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/CallOutreach/Report/Batch/:batchId'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
                        <OutreachBatchDetail />
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/CallOutreach/Report/Staff/:userId'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
                        <OutreachStaffDetail />
                      </React.Suspense>
                    }
                  />
                  <Route
                    path='/CallOutreach/Report/Results'
                    element={
                      <React.Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
                        <OutreachResultsDetail />
                      </React.Suspense>
                    }
                  />


                  {/* =========================================
                      USERS
                      ========================================= */}

                  <Route
                    path='/users'
                    element={
                      <AdminRoute auth={user}>
                        <Users />
                      </AdminRoute>
                    }
                  />


                  {/* =========================================
                      SMTP SETTINGS
                      ========================================= */}

                  <Route
                    path='/smtpsettings'
                    element={
                      <AdminRoute auth={user}>
                        <SMTPForm />
                      </AdminRoute>
                    }
                  />


                  {/* =========================================
                      USER CREATE
                      ========================================= */}

                  <Route
                    path='/users/create'
                    element={
                      <AdminRoute auth={user}>
                        <UserCreate />
                      </AdminRoute>
                    }
                  />


                  {/* =========================================
                      PROFILE
                      ========================================= */}

                  <Route
                    path='/ProfileDisplay'
                    element={<ProfileDisplay />}
                  />

                </Route>


                {/* =============================================
                    UNKNOWN AUTHENTICATED ROUTE
                    ============================================= */}

                {/* <Route
                  path="*"
                  element={
                    <Navigate
                      to="/context"
                      replace
                    />
                  }
                /> */}

                <Route
                  path="*"
                  element={
                    <Navigate
                      to="/context"
                      replace
                    />
                  }
                />
              </>

            ) : (

              /* =================================================
                 NOT AUTHENTICATED
                 ================================================= */

              <>

                <Route
                  path='/'
                  element={<Login setUser={setUser} />}
                />

                <Route
                  path="/updateLeads/:id"
                  element={<LeadsUpdateForms />}
                />

                <Route
                  path='*'
                  element={
                    <Navigate
                      to='/login'
                      replace
                    />
                  }
                />

                <Route
                  path="/login"
                  element={<Login />}
                />

              </>

            )}

          </Routes>

        </ContextShell>

      </Router>

    </NotificationProvider>
  );
}
