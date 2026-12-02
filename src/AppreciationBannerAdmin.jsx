import axios from "axios";
import { useEffect, useState } from "react";
import config from "./config";
import {useGetSessionUser} from  "./SessionContext"
import { Trash2 } from "lucide-react";
import { useMessageBox } from "./Notification"; 
import { MESSAGE_TYPES, BannerMessages, ApiEndpoints } from "./Constants";

function AppreciationBannerAdmin() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const { user: sessionUser } = useGetSessionUser();
  const [messages, setMessages] = useState([]);
  const { showMessage } = useMessageBox();

    // Convert date into DD/MM/YYYY format
  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
  };
  const activeCount = messages.filter(
  (msg) => msg.status?.toLowerCase() === "active"
).length;

const inactiveCount = messages.filter(
  (msg) => msg.status?.toLowerCase() === "inactive"
).length;

//userId: sessionUser.user.userId
useEffect (() => {
  const fetchMessages = async () => {
    debugger;
    setLoading(true);
    try {
      const apiStr = config.apiUrl + ApiEndpoints.GET_USER_MESSAGES_FOR_DELETE;
      const response = await axios.get(apiStr, {
      params: { userId: sessionUser.user.userId },
      });
      debugger
      setMessages(response.data);
      console.log("Fetched messages:", response.data);
      debugger;
    } catch (error) {
      console.error("Error fetching messages:", error);
    } finally {
      setLoading(false);
    }
  };
  fetchMessages();
}, []);


  const handleDelete = async (messageToDelete) => {
    //const messageToDelete = messages[index];
debugger;
    console.log("Deleting message:", messageToDelete);
    if (!messageToDelete) return;

    let sendinfVar={  id:messageToDelete.id,
          message: messageToDelete.message ,
          userId: messageToDelete.userId,
          UserNameForDisplay:messageToDelete.userNameForDisplay,
          requestedByUserID:sessionUser.user.userId,
          createdAt:messageToDelete.createdAt,
         
        }

    setLoading(true);
    try {
      const deleteUrl = config.apiUrl + ApiEndpoints.DELETE_MESSAGE;

      await axios.post( deleteUrl,sendinfVar,{
          headers: { "Content-Type": "application/json" },
        });

     // showMessage("Message deleted successfully!", MESSAGE_TYPES.INFO);

      setMessages((prevMessages) =>
        prevMessages.filter((msg) => msg.id !== messageToDelete.id)
      );

      // Show success message
     showMessage(
     `"${messageToDelete.message}"\n\n${BannerMessages.DELETE_SUCCESS}`, MESSAGE_TYPES.INFO
   
);
    } catch (error) {
      console.error("Error deleting message:", error);
      showMessage(BannerMessages.DELETE_FAIL, MESSAGE_TYPES.ERROR);
    } finally {
      setLoading(false);
    }
  };debugger;
  const sendMessage = async () => {
    if (!text.trim()) {
      showMessage(BannerMessages.EMPTY_MESSAGE_ERROR, MESSAGE_TYPES.ERROR);
      return;
    }

    setLoading(true);
    try {
     
    const apiStr = config.apiUrl + ApiEndpoints.POST_MESSAGE;
     const RES= await axios.post(
        apiStr,
        { message: text ,
          userId: sessionUser.user.userId,
          userNameForDisplay:sessionUser.user.userId,
          requestedByUserID:sessionUser.user.userId,
          createdAt:new Date().toISOString()

        },
        {
          headers: { "Content-Type": "application/json" },
        }
      );
          setMessages((prevMessages) => [
      RES.data,
  ...prevMessages
]);

debugger;
      console.log("api result:",RES);
      showMessage(
        `"${RES.data.message}"\n\n${BannerMessages.BROADCAST_SUCCESS}`, MESSAGE_TYPES.INFO
);
      setText(""); // clear textarea

    } catch (error) {

    console.error("Error sending message:", error);
    showMessage(BannerMessages.SEND_FAIL, MESSAGE_TYPES.ERROR);
    console.log(error.response.data);
    console.log(error.response.status);

    } finally {

      setLoading(false);
      
    }
    
  };

  return (
    <div>
    <div className="p-4 bg-white shadow rounded-md max-w-4xl mx-auto mt-10">
      <h2 className="text-xl font-semibold mb-3 ">Send Appreciation Message</h2>
           
      <textarea
        className="border border-gray-300 p-2 w-full rounded-md focus:ring focus:ring-blue-100"
        rows="3"
        placeholder="Type appreciation message..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={loading}
      />

      <button
        onClick={sendMessage}
        className={`bg-blue-500 text-white px-4 py-2 mt-2 rounded hover:bg-blue-600 ${
          loading ? "opacity-50 cursor-not-allowed" : ""
        }`}
        disabled={loading}
      >
        {loading ? "Sending..." : "Send Appreciation"}
      </button>
    </div>
   <div className="flex justify-center mt-10">
      <div className="w-full max-w-6xl bg-white rounded-xl border border-blue-100 shadow-md p-5"> 
        
       <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b-2 border-blue-300 pb-2">

  {/* Sent Messages Heading */}
  <h2 className="text-lg font-semibold text-blue-800">
    Sent Messages
  </h2>

  {/* Active and Inactive Counts */}
  <div className="flex gap-3">
    <span className="bg-green-100 text-green-700 px-3 py-1 rounded-md  text-xs font-semibold">
      Active: {activeCount}
    </span>

    <span className="bg-red-100 text-red-700 px-3 py-1 rounded-md  text-xs font-semibold">
      Expired: {inactiveCount}
    </span>
  </div>

</div>
     
        <div className="overflow-x-hidden overflow-y-auto max-h-[400px] rounded-lg">
          <table className="w-full min-w-[1000px] table-fixed text-sm text-gray-700 border-collapse">
            <thead className="bg-blue-50 text-blue-700 sticky top-0 z-10">
              <tr>
                <th className="py-2 px-2 w-12 text-center font-medium border-b border-blue-100">#</th>
                <th className="py-2 px-4 text-left font-medium  border-b border-blue-100  align-middle w-[280px]">Message</th>
                <th className="py-2 px-4 text-left font-medium border-b border-blue-100 max-w-[550px]"> Created Date</th>
                <th className="py-2 px-4 text-left font-medium border-b border-blue-100  max-w-[550px]"> Expiry Date</th>
                <th className="py-2 px-4 text-center font-medium align-middle w-[100px]">Status</th>
                <th className="py-2 px-4 text-center font-medium border-b border-blue-100 "> Created By</th>
                <th className="py-2 px-4 w-12 text-center font-medium border-b border-blue-100 w-[100px] ">Action</th>
              </tr>
            </thead>

            <tbody>
              {messages.length === 0 ? (
                <tr>
                  <td
                    colSpan="4"
                    className="py-4 px-4 text-center text-gray-500 italic"
                  >
                    No messages found.
                  </td>
                </tr>
              ) : (
                messages.map((msg, index) => (
                  <tr  key={index}  className="hover:bg-blue-50 transition-colors" >
                    <td className="py-2 px-2 w-12 text-center">{index + 1}</td>
                    <td  className="py-2 px-4 text-left align-top w-[280px] whitespace-normal break-words">{msg.message}</td>
                    <td className="py-2 px-4 w-[150px] text-gray-600 text-sm">
                      {formatDate(msg.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-4 w-[150px]">{formatDate( new Date( new Date(msg.createdAt).getTime() + 24 * 60 * 60 * 1000) )}</td>
                    <td className="py-2 px-4 text-center align-middle w-[100px]">
                       <span style={{  backgroundColor: msg.status === "Active" ? "#c7f8df" : "#f5b5b5",
                        color: msg.status === "Active" ? "#047857" : "#dc2626",
                        padding: "5px 12px",borderRadius: "5px",fontSize: "12px", fontWeight: "500", display: "inline-block", textAlign:"center" }}>
                        {msg.status}
                       </span>
                    </td>
                    <td style={{ textAlign: "center" }} className="py-2 px-4">{msg.userNameForDisplay}</td>
                    <td className="py-2 px-4 w-12 text-center">
                      <button
                        onClick={() => handleDelete(msg)}
                        className="text-red-600 hover:text-red-600 transition-colors"
                        title="Delete message">
                        <Trash2 size={16} strokeWidth={1.6} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>


    </div>
  );
}

export default AppreciationBannerAdmin;
