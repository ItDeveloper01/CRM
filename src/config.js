//DO NOT DELETE
//UNCOMMENT FOR IIS DEPLOYMENT

// const config = {
//   apiUrl: 'http://192.168.1.19:80/api',
//   socketUrl: 'http://192.168.1.19:80/appreciationHub',
// };

// END

// https (Prod, with DNS): same address the user opened. http (no DNS): same server, Gateway port 5015.
const BASE_URL = window.location.protocol === "https:" ? window.location.origin : `http://${window.location.hostname}:5015`;

const config = {
  apiUrl: `${BASE_URL}/oltp`,
  socketUrl: `${BASE_URL}/appreciationHub`,
  notificationUrl: `${BASE_URL}/notificationHub`,
  olapUrl: `${BASE_URL}/olap`,
  operationsUrl: `${BASE_URL}/operations`,
};


export default config;




