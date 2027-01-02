import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import config from './config';
import { takeRememberedPage } from './Notifications/afterLogin';
import axios from 'axios';
import { UserProvider } from './SessionContext';
import { useGetSessionUser } from './SessionContext';

const BYPASS_CONTEXT_WRAPPER = false;

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [userId, setUserId] = useState('');
  const [error, setError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();

  const { setUser, setMenu } = useGetSessionUser();   // ✅ from context
  //const navigate = useNavigate();
const handleLogin = async (e) => {
  console.log("user", username);
  console.log("pass:", password);

  e.preventDefault();

  setError("");
  setErrorMsg("");

  const formdata = {
    userId: username,
    password: password,
  };

  try {

    debugger;
    console.log("config APIURL ", config.API_URL);

    const APIURL = config.apiUrl + "/users/login";

    console.log(
      "Connection String to User ...." + APIURL
    );

    

    const response = await axios.post(APIURL, formdata);

    // console.log(
    //   "Login response:",
    //   response
    // );

    // -------------------------------------------------------
    // Save user details
    // -------------------------------------------------------

    sessionStorage.setItem(
      "loggedInUser",
      JSON.stringify(response.data)
    );

    const loginMenu = Array.isArray(response.data?.menu)
      ? response.data.menu
      : [];

    // -------------------------------------------------------
    // Update global auth context
    // -------------------------------------------------------

    const authData = {
      isLoggedIn: true,

      role: response.data.user.role,

      user: {
        id: response.data.user.userId,
        name: response.data.user.firstName,
        ...response.data.user,
      },
      
      token: response.data.token,

      permissions: response.data.permissions,

      availableContexts: response.data.availableContexts || [],
    };

    setUser(authData);

    setMenu(loginMenu);

    sessionStorage.setItem(
      "menu",
      JSON.stringify(loginMenu)
    );

    // -------------------------------------------------------
    // Context-based navigation
    // ContextWrapper will:
    // 1. Load user's contexts
    // 2. Select default context
    // 3. Load menus for that context
    // 4. Navigate to valid route
    // -------------------------------------------------------

    navigate(takeRememberedPage() || (BYPASS_CONTEXT_WRAPPER ? "/dashboard" : "/context")); // Release V9 · a page opened from an email

  } catch (err) {

    console.log("Login error:", err);

    if (err.response && err.response.data) {

        console.log("Status:", err.response.status);
        console.log("Backend response:", err.response.data);

        // Get exception message from backend
        const backendMessage = err.response.data?.message;

        setErrorMsg(
            backendMessage || "Login failed. Please try again."
        );

    } else {

        setErrorMsg("Unable to connect to server. Please try again.");

        console.log("Network Error:", err);
    }
}
};
  return (
    // <div className='flex h-screen items-center justify-center bg-gray-100'>

    <div

      className="flex h-screen items-center justify-center bg-center bg-no-repeat"
      style={{
        backgroundImage: "url('/CRM_Background5.png')",
        backgroundSize: "100% 100%", // fills width, keeps aspect ratio(height of image)
        backgroundAttachment: "fixed", // helps prevent vertical scaling

      }}
    >
      <div className="relative flex flex-col items-center bg-opacity-90">
        <h1
          className="relative text-6xl font-extrabold text-[#0056b3] mb-10 tracking-wider drop-shadow-xl"
        >
          Girikand CRM
        </h1>


        <form

          onSubmit={handleLogin}
          className='bg-white p-6 rounded-lg shadow-md w-80'>
          <h2 className='text-2xl font-bold mb-4 text-center'>Login</h2>
          <input
            type='text'
            placeholder='Username'
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className='w-full border px-3 py-2 mb-3 rounded'
          />
          <input
            type='password'
            placeholder='Password'
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className='w-full border px-3 py-2 mb-3 rounded'
          />
          <button
            type='submit'
            className='w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700'>
            Login
          </button>
          {errorMsg && (
    <div style={{ color: "red" }}>
        {errorMsg}
    </div>
)}
        </form>
      </div>
    </div>
  );
}
