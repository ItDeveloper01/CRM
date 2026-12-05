// import { createContext, useContext, useState, useEffect } from "react";

// const UserContext = createContext();

// export function UserProvider({ children }) {
//   const [user, setUser] = useState(() => {
//     const saved = localStorage.getItem("auth");
//     return saved ? JSON.parse(saved) : { isLoggedIn: false, role: null, user: null };
//   });

//   const [menu, setMenu] = useState(() => {
//     const savedMenu = localStorage.getItem("menu");
//     return savedMenu ? JSON.parse(savedMenu) : [];
//   });

//   // Sync state with localStorage whenever it changes
//   useEffect(() => {
//     debugger;
//      console.log("User state changed:", user);
//      console.log("Menu state changed:", menu);
//     if (user?.isLoggedIn) {
//       localStorage.setItem("auth", JSON.stringify(user));
//       localStorage.setItem("menu", JSON.stringify(menu));
//     } else {
//       localStorage.removeItem("auth");
//       localStorage.removeItem("menu");
//     }
//   }, [user, menu]);

//   // Optional: logout helper
//   const logout = () => {
//     setUser({ isLoggedIn: false, role: null, user: null });
//     localStorage.removeItem("auth");
//     localStorage.removeItem("menu");
//     setMenu([]);
//   };

//   return (
//     <UserContext.Provider value={{ user, setUser, menu, setMenu, logout }}>
//       {children}
//     </UserContext.Provider>
//   );
// }

// export function useGetSessionUser() {
//   return useContext(UserContext);
// }

import { createContext, useContext, useCallback, useState } from "react";

const UserContext = createContext();

// [per-tab-user] Login data is kept in sessionStorage so every browser tab
// carries its own logged-in user. Remove copies that older versions left in
// the shared localStorage, so no tab can pick up another user's details.
["auth", "menu", "loggedInUser", "currentContext"].forEach((key) =>
  localStorage.removeItem(key)
);
// [/per-tab-user]

export function UserProvider({ children }) {
  //const [user, setUser] = useState(null); // will hold {id, name, roles...}
  const [user, setUser]= useState(() => 
    {
    const saved = sessionStorage.getItem("auth");
    const sideMenu = sessionStorage.getItem("menu");
    return saved ? JSON.parse(saved) : { isLoggedIn: false, role: null, user: null };
  });

  const [menu, setMenu] = useState(() => {
    const savedMenu = sessionStorage.getItem("menu");
    if (savedMenu) {
      return JSON.parse(savedMenu);
    }

    const loggedInUser = sessionStorage.getItem("loggedInUser");

    if (loggedInUser) {
      const parsedUser = JSON.parse(loggedInUser);
      return Array.isArray(parsedUser?.menu) ? parsedUser.menu : [];
    }

    return [];
  });

  const logout = useCallback(() => {
    setUser({ isLoggedIn: false, role: null, user: null });
    sessionStorage.removeItem("auth");
    sessionStorage.removeItem("menu");
    sessionStorage.removeItem("loggedInUser");
    sessionStorage.removeItem("currentContext");
    setMenu([]);
  }, []);


  return (
    <UserContext.Provider value={{ user, setUser, menu, setMenu, logout }}>
      {children}
    </UserContext.Provider>
  );
}

export function useGetSessionUser() {
  return useContext(UserContext);
}
