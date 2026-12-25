import React from "react";
import { Bell } from "lucide-react";
import config from "./config";
import axios from "axios";
import { useGetSessionUser } from "./SessionContext";
import { Eye, Pencil } from "lucide-react";
import { useNavigate } from "react-router-dom";
// Release V8 · Custom reminders: the user's own reminders show here too
import { useCanManageReminders, useDueReminders } from "./Reminders/useDueReminders";
import { completeMyCustomReminder, openMyReminders, openReminderLead, snoozeMyCustomReminder } from "./Reminders/customReminderApi";
import { useMessageBox } from "./Notification";
import { MESSAGE_TYPES } from "./Constants";


// =========================
// OLD CODE - KEEP FOR REFERENCE
// =========================


// function ReminderPanel({ reminders = [] }) {
//   const grouped = reminders.reduce((acc, r) => {
//     acc[r.type] = acc[r.type] || [];
//     acc[r.type].push(r);
//     return acc;
//   }, {});

//   const { user: sessionUser } = useGetSessionUser();
//   const getRemindersAPI = config.apiUrl + "/Reminders/GetReminders";

// useEffect(() => {
//   const fetchReminders = async () => {
//     try {
//       const response = await axios.get(getRemindersAPI, {
//         params: {
//           userID: sessionUser.user.id
//         },
//         // headers: {
//         //   Authorization: `Bearer ${sessionUser.token}`
//         // }
//       });

//       console.log("Fetched Reminders:", response.data);
//     } catch (error) {
//       console.error(
//         "Error fetching reminders:",
//         error.response?.data || error
//       );
//     }
//   };

//   fetchReminders();
// }, []);


//   return (
//     <div className="relative mx-2 mb-3 rounded-lg p-[2px] rainbow-border">
//       <div className="bg-white rounded-lg shadow-sm h-120 flex flex-col">
//         {/* Header */}
//         <div className="font-bold p-2 border-b flex items-center justify-center gap-1 animate-pulse text-red-600">
//           <Bell size={18} />
//           REMINDERS
//         </div>

//         {/* Marquee container */}
//         <div className="relative h-60 overflow-hidden text-sm px-2 py-1">
//           <div className="animate-vertical-marquee">
//             {/* Original content */}
//             {Object.keys(grouped).map((group) => (
//               <div key={group} className="mb-2">
//                 <div className="font-semibold">{group}</div>
//                 {grouped[group].map((r) => (
//                   <div
//                     key={r.id}
//                     className={`pl-2 py-0.5 rounded ${
//                       r.urgent
//                         ? "bg-red-100 text-red-700 font-semibold"
//                         : "text-gray-700"
//                     }`}
//                   >
//                     • {r.text}
//                   </div>
//                 ))}
//               </div>
//             ))}

//             {/* Duplicate content for infinite scroll */}
//             {Object.keys(grouped).map((group) => (
//               <div key={`${group}-dup`} className="mb-2">
//                 <div className="font-semibold">{group}</div>
//                 {grouped[group].map((r) => (
//                   <div
//                     key={`${r.id}-dup`}
//                     className={`pl-2 py-0.5 rounded ${
//                       r.urgent
//                         ? "bg-red-100 text-red-700 font-semibold"
//                         : "text-gray-700"
//                     }`}
//                   >
//                     • {r.text}
//                   </div>
//                 ))}
//               </div>
//             ))}
//           </div>
//         </div>

//         {/* Animation styles */}
//         <style>{`
//           @keyframes vertical-marquee {
//             0% { transform: translateY(0%); }
//             100% { transform: translateY(-50%); }
//           }

//           .animate-vertical-marquee {
//             animation: vertical-marquee 20s linear infinite;
//           }
//         `}</style>
//       </div>
//     </div>
//   );
// }

// export default ReminderPanel;



// import { useEffect, useState } from "react";
// import axios from "axios";
// import { Bell, Eye } from "lucide-react";
// import useGetSessionUser from "../hooks/useGetSessionUser";
// import config from "../config";


function ReminderPanel() {
  const { reminders, setReminders } = useDueReminders(); // Release V8: generated + custom reminders
  const canManage = useCanManageReminders();
  const { showMessage } = useMessageBox();
  const { user: sessionUser } = useGetSessionUser();
  const navigate = useNavigate();


  const snoozeReminderAPI = config.apiUrl + "/Reminders/Snooze";
  const acknowledgeReminderAPI = config.apiUrl + "/Reminders/Acknowledge";

  // Release V8 · Custom reminders: Snooze / OK of the user's own reminder, then the list reloads by itself
  const changeCustomReminder = async (change, dto) => {
    try {
      await change(dto.customId, sessionUser?.token);
    } catch (error) {
      showMessage(error.message, MESSAGE_TYPES.ERROR);
    }
  };


  // =========================
  // GROUP BY EVENT TYPE
  // =========================
  const grouped = reminders.reduce((acc, r) => {
    const key = r.eventType || "Others";
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  // =========================
  // ACTION PLACEHOLDERS
  // =========================
  const onViewDetails = (dto) => openReminderLead(dto); // Release V8: the window is in Reminders/ReminderLeadWindow.jsx

  const onSnooze = async (dto) => {
    console.log("SNOOZE DTO →", dto);
    if (dto.isCustom) return changeCustomReminder(snoozeMyCustomReminder, dto);
    // POST /Reminders/Snooze
   
 const setRemindersStatus = async () => {
       try {
      //   const res = await axios.put(snoozeReminderAPI, {
      //     params: { userID: dto }
      //   });


         const response = await axios.put(snoozeReminderAPI, dto, { headers: { "Content-Type": "application/json" } });
        //setReminders(res.data || []);
         setReminders(prev => prev.filter(r => r.id !== dto.id));

        console.log("snoozed Reminders", response.data);
      } catch (err) {
        console.error("Error snoozing reminders", err);
      }
    };

    setRemindersStatus();

     debugger;
  };

  const hasReminders =
  grouped &&
  Object.values(grouped).some(list => list.length > 0);
  const onAcknowledge = async (dto) => {
    console.log("ACKNOWLEDGE DTO →", dto);
    if (dto.isCustom) return changeCustomReminder(completeMyCustomReminder, dto);
   

     const setRemindersStatus = async () => {
      try {
        const response = await axios.put(acknowledgeReminderAPI, dto, { headers: { "Content-Type": "application/json" } });
         // POST /Reminders/Acknowledge
        setReminders(prev => prev.filter(r => r.id !== dto.id));
        //setReminders(res.data || []);
        console.log("acknowledged Reminders", response.data);
      } catch (err) {
        console.error("Error acknowledging reminders", err);
      }
    };

    setRemindersStatus();
     debugger;
  };

  // Release V8: stay while a lead opened from here is on screen, even if its last reminder was just deleted
  // and always for users who may add reminders, so "View all" can be reached on every page
  if (!hasReminders && !canManage) {
  return null; // 🔹 render nothing
     }

  return (
    <div className="reminder-sidebar">
      <div className="reminder-wrapper">
        {/* HEADER */}
        <div className="header">
          {/* Release V8: the bell rings gently, only while something is due */}
          <Bell size={16} className={hasReminders ? "rem-bell-soft" : ""} aria-hidden="true" />
          <span>REMINDERS{hasReminders ? ` (${reminders.length})` : ""}</span>
          {canManage && (
            <button type="button" className="manage-btn" onClick={() => openMyReminders()} title="See all my reminders and add new ones">
              View all
            </button>
          )}
        </div>

        {/* CONTENT */}
        {hasReminders && (
        <div className="content">
          <div className="marquee">

            {Object.keys(grouped).map(group => (
              <div key={group} className="group">
                <div className="group-title">
                  {group} ({grouped[group].length})
                </div>

                {grouped[group].map(r => (
                  <div
                    key={r.id}
                    className={`reminder-card ${r.offsetDays <= 1 ? "urgent" : ""} ${r.isToday ? "today" : ""}`}
                  >
                    {r.isOverdue && <span className="overdue-label">Overdue</span>}
                    {/* NAME */}
                    <div className="name">
                      <span className="fname">{r.fName}</span>
                      <span className="lname">{r.lName}</span>
                    </div>

                    {/* MESSAGE */}
                    <div>
                      <div className="message">{r.message}</div>
                      <div className="phoneNo">{r.mobileNo}</div>
                     </div>

                    {/* ACTIONS */}
                    <div className="actions">
                      {!(r.isCustom && !r.leadId) && (
                      <button
                        className="icon-btn"
                        onClick={() => onViewDetails(r)}
                        title="View Details"
                      >
                        <Eye size={14} />
                      </button>
                      )}

                      {r.isCustom && canManage && (
                      <button
                        className="icon-btn"
                        onClick={() => openMyReminders(r.customId)}
                        title="Edit reminder"
                      >
                        <Pencil size={14} />
                      </button>
                      )}

                      <button
                        className="btn snooze"
                        onClick={() => onSnooze(r)}
                      >
                        Snooze
                      </button>

                      <button
                        className="btn ok"
                        onClick={() => onAcknowledge(r)}
                      >
                        OK
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}

          </div>
        </div>
        )}
      </div>

      {/* =========================
          STYLES
      ========================== */}
      <style>{`
        /* ------------------------
           RESPONSIVE SIDEBAR
        -------------------------*/
        .reminder-sidebar {
          width: 100%;
          max-width: 280px;           /* Desktop sidebar */
        }

        @media (max-width: 1024px) {
          .reminder-sidebar {
            max-width: 240px;
          }
        }

        @media (max-width: 768px) {
          .reminder-sidebar {
            max-width: 100%;
          }
        }

        /* ------------------------
           WRAPPER
        -------------------------*/
        .reminder-wrapper {
          background: white;
          border-radius: 10px;
          box-shadow: 0 2px 8px rgba(0,0,0,0.08);
          overflow: hidden;
        }

        .header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 8px;
          font-weight: 700;
          font-size: 13px;
          color: #dc2626;
          border-bottom: 1px solid #eee;
        }

        .manage-btn {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          margin-left: auto;
          padding: 5px 8px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          background: #fff;
          color: #374151;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .manage-btn:hover {
          background: #f3f4f6;
        }

        /* ------------------------
           CONTENT + MARQUEE
        -------------------------*/
        .content {
          height: 300px;
          overflow: hidden;
        }

        .marquee {
          animation: scroll 14s linear infinite;
        }

        .content:hover .marquee {
          animation-play-state: paused;
        }

        @keyframes scroll {
          0% { transform: translateY(0); }
          100% { transform: translateY(-50%); }
        }

        @media (max-width: 768px) {
          .marquee {
            animation: none;
          }
          .content {
            height: auto;
          }
        }

        /* ------------------------
           GROUP
        -------------------------*/
        .group {
          padding: 6px;
        }

        .group-title {
          font-weight: 600;
          font-size: 12px;
          margin-bottom: 4px;
        }

        /* ------------------------
           CARD (COMPACT)
        -------------------------*/
        .reminder-card {
          background: #f8f9fe;
          border: 1px solid #d9def0;
          border-left: 3px solid #8d9be0;
          border-radius: 9px;
          box-shadow: 0 1px 3px rgba(30,41,80,0.08);
          padding: 8px 9px;
          margin-bottom: 7px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .reminder-card.urgent {
          background: #fff0f2;
          border-color: #f3bfc6;
          border-left-color: #dc5566;
        }

        .overdue-label {
          align-self: flex-start;
          padding: 0 7px;
          border-radius: 999px;
          background: #c93a4c;
          color: #fff;
          font-size: 10.5px;
          font-weight: 600;
        }

        .reminder-card.today {
          background: #ebfaf7;
          border-color: #a5dcd4;
          border-left-color: #14a596;
        }

        .name {
          line-height: 1.05;
        }

        .fname {
          font-size: 12.5px;
          font-weight: 600;
          color: #1f2937;
        }

        .lname {
          font-size: 12.5px;
          color: #555;
        }

        .message {
          font-size: 12px;
          color: #374151;
          overflow-wrap: anywhere;
        }

        .phoneNo {
          font-size: 11.5px;
          color: #6b7280;
        }

        /* ------------------------
           ACTIONS
        -------------------------*/
        .actions {
          display: flex;
          gap: 4px;
          align-items: center;
        }

        .icon-btn {
          background: none;
          border: none;
          color: #6b7280;
          cursor: pointer;
          padding: 4px;
        }

        .btn {
          flex: 1;
          border-radius: 999px;
          padding: 3px 0;
          font-size: 11px;
          border: 1px solid transparent;
          cursor: pointer;
        }

        .btn.snooze {
          background: #fdf1cf;
          border-color: #ecd08c;
          color: #7a4f0e;
        }

        .btn.ok {
          background: #dcf5e4;
          border-color: #a5d9b7;
          color: #1d6239;
        }
      `}</style>
    </div>
    
  );
}

export default ReminderPanel;

