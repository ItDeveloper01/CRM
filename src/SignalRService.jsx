// import * as signalR from "@microsoft/signalr";

// class SignalRService {
//   constructor() {
//     this.connection = null;
//   }

//   buildConnection(token, url) {
//     if (this.connection) return;

//     this.connection = new signalR.HubConnectionBuilder()
//       .withUrl(url, {
//         accessTokenFactory: () => token,
//       })
//       .withAutomaticReconnect()
//       .configureLogging(signalR.LogLevel.Information)
//       .build();

//     // ✅ REGISTER HANDLERS IMMEDIATELY AFTER BUILD
//     // This guarantees they exist BEFORE start()

//     this.connection.on("LeadAssigned", () => {});
//     this.connection.on("transferredleaddto", () => {});
//     this.connection.on("ReceiveNotification", () => {});

//     this.connection.onclose((err) => {
//       console.warn("❌ Notification Connection closed:", err);
//     });
//   }

//   async start() {
//     if (!this.connection) return;

//     if (
//       this.connection.state === signalR.HubConnectionState.Disconnected
//     ) {
//       try {
//         await this.connection.start();
//         console.log("✅ Connected to NotificationHub");
//       } catch (err) {
//         console.error("🚫 SignalR connection failed:", err);
//       }
//     }
//   }

//   on(eventName, callback) {
//     this.connection?.on(eventName, callback);
//   }

//   off(eventName, callback) {
//     this.connection?.off(eventName, callback);
//   }
// }

// export default new SignalRService();

// import * as signalR from "@microsoft/signalr";
// import config from "./config";

// class SignalRService {
//   constructor() {
//     this.connection = null;
//   }

//   startConnection(token) {
//     if (this.connection) return this.connection;

//     this.connection = new signalR.HubConnectionBuilder()
//       .withUrl(config.notificationUrl, {
//         accessTokenFactory: () => token,
//       })
//       .withAutomaticReconnect()
//       .configureLogging(signalR.LogLevel.Information)
//       .build();

//     this.connection
//       .start()
//       .then(() => console.log("✅ SignalR Connected"))
//       .catch((err) => console.error("🚫 SignalR Connection Failed:", err));

//     this.connection.onclose(() => {
//       console.warn("❌ SignalR Connection closed");
//     });

//     return this.connection;
//   }

//   getConnection() {
//     return this.connection;
//   }

//   // ✅ ADD THIS
//   on(eventName, callback) {
//     this.connection?.on(eventName, callback);
//   }

//   // ✅ ADD THIS
//   off(eventName, callback) {
//     this.connection?.off(eventName, callback);
//   }
// }

// export default new SignalRService();


import * as signalR from "@microsoft/signalr";
import config from "./config";

const RECONNECT_MS = [0, 2000, 5000, 10000]; // then every 30 seconds
const RETRY_MS = 30000;

// One live connection for the logged in user. Handlers stay registered whatever the state of the connection.
class SignalRService {

  static connection = null;
  static handlers = [];
  static connectedListeners = new Set();
  static retryTimer = null;
  static tail = Promise.resolve(); // starts and stops run one after the other

  /** getToken: read at every (re)connect, so a renewed login is used. */
  static start(getToken) {
    return this.enqueue(async () => {
      await this.close();
      this.connection = new signalR.HubConnectionBuilder()
        .withUrl(config.notificationUrl, {
          accessTokenFactory: getToken,
          transport:
            signalR.HttpTransportType.WebSockets |
            signalR.HttpTransportType.LongPolling,
        })
        .withAutomaticReconnect({
          nextRetryDelayInMilliseconds: ({ previousRetryCount }) => RECONNECT_MS[previousRetryCount] ?? RETRY_MS,
        })
        .configureLogging(signalR.LogLevel.Warning)
        .build();
      this.handlers.forEach(({ event, handler }) => this.connection.on(event, handler));
      this.connection.onreconnected(() => this.reportConnected());
      await this.tryStart(this.connection);
    });
  }

  static stop() {
    return this.enqueue(() => this.close());
  }

  /** Called at every connect, to fetch what was missed. Returns the function to stop it. */
  static onConnected(listener) {
    this.connectedListeners.add(listener);
    return () => this.connectedListeners.delete(listener);
  }

  static safeOn(event, handler) {
    if (this.handlers.some((h) => h.event === event && h.handler === handler)) return;
    this.handlers.push({ event, handler });
    this.connection?.on(event, handler);
  }

  static safeOff(event, handler) {
    this.handlers = this.handlers.filter((h) => !(h.event === event && h.handler === handler));
    this.connection?.off(event, handler);
  }

  static enqueue(action) {
    this.tail = this.tail.then(action).catch((err) => console.error("SignalR:", err));
    return this.tail;
  }

  static async tryStart(connection) {
    try {
      await connection.start();
      this.reportConnected();
    } catch (err) {
      console.warn("SignalR could not connect, trying again later:", err?.message);
      this.retryTimer = setTimeout(() => {
        if (this.connection === connection) this.enqueue(() => (this.connection === connection ? this.tryStart(connection) : undefined));
      }, RETRY_MS);
    }
  }

  static async close() {
    clearTimeout(this.retryTimer);
    const connection = this.connection;
    this.connection = null;
    await connection?.stop();
  }

  static reportConnected() {
    this.connectedListeners.forEach((listener) => listener());
  }
}

export default SignalRService;
