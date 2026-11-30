import axios from "axios";

const baseURL = (
  import.meta.env?.VITE_API_BASE_URL ||
  "https://mapup-backend-v794.onrender.com"
).replace(/\/+$/, "");

const RAW_WS_URL =
  import.meta.env?.VITE_WS_BASE_URL ||
  "wss://mapup-backend-v794.onrender.com";

const wsBaseURL = RAW_WS_URL.replace(/\/+$/, "");
export const apiClient = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const usersApi = {
  geofencesList: () => apiClient.get("/geofences").then((res) => res.data),
  healthCheck: () => apiClient.get("/health").then((res) => res.data),

  createGeofence: (data) =>
    apiClient.post("/geofences", data).then((res) => res.data),
  vehiclesList: () => apiClient.get("/vehicles").then((res) => res.data),
  createVehicle: (data) =>
    apiClient.post("/vehicles", data).then((res) => res.data),
  updateVehicleLocation: (data) =>
    apiClient.post("/vehicles/location", data).then((res) => res.data),
  createAlertSocket: (path = "/ws/alerts") => {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return new WebSocket(`${wsBaseURL}${normalizedPath}`);
  },
  getAlerts: () => apiClient.get("/alerts/history"),
  getAlertRules: () => apiClient.get("/alerts/rules").then((res) => res.data),
  getViolationVelocity: () =>
    apiClient.get("/violations/velocity").then((res) => res.data),
  configureAlert: (data) =>
    apiClient.post("/alerts/configure", data).then((res) => res.data),
  getViolationHistory: (params) =>
    apiClient.get("/violations/history", { params }).then((res) => res.data),
  getVehicleLocationHistory: (vehicleId) =>
    apiClient
      .get(`/vehicles/location/${vehicleId}/history`)
      .then((res) => res.data),
  subscribeAlerts: ({ onMessage, onError, onOpen, onClose } = {}) => {
    let socket;
    let reconnectTimer;
    let reconnectAttempts = 0;
    let isUnsubscribed = false;

    const connect = () => {
      if (isUnsubscribed) return;

      socket = new WebSocket(`${wsBaseURL}/ws/alerts`);

      socket.onopen = (event) => {
        reconnectAttempts = 0;
        onOpen?.(event);
      };

      socket.onmessage = (event) => {
        let data = event.data;

        try {
          data = JSON.parse(event.data);
        } catch {
          // Keep raw string if payload is plain text.
        }

        onMessage?.(data, event);
      };

      socket.onerror = (event) => {
        onError?.(event);
      };

      socket.onclose = (event) => {
        onClose?.(event);

        if (isUnsubscribed) return;

        reconnectAttempts++;

        const delay = Math.min(1000 * 2 ** (reconnectAttempts - 1), 30000);

        console.log(`WebSocket disconnected. Retrying in ${delay / 1000}s`);

        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      isUnsubscribed = true;
      clearTimeout(reconnectTimer);

      if (
        socket?.readyState === WebSocket.OPEN ||
        socket?.readyState === WebSocket.CONNECTING
      ) {
        socket.close();
      }
    };
  },
};
