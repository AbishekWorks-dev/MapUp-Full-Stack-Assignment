import {  useEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";

import GeoFleetLayout from "./layouts/GeoFleetLayout";
import GeoFleetSimulator from "./pages/GeoFleetSimulator";
import GeoFleetDashboard from "./pages/GeoFleetDashboard";
import GeoFleetVehicles from "./pages/GeoFleetVehicles";
import GeoFleetAlerts from "./pages/GeoFleetAlerts";
import { dispatchTelemetryAlert } from "./components/dispatchTelemetryAlert";
import { ToastContainer } from "react-toastify";

import "./styles/geofleet-toastify.css";
import { usersApi } from "./service/api";
import AlertPage from "./pages/AlertPage";

function GlobalAlertListener({ setIsWebSocket }) {
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = usersApi.subscribeAlerts({
      onOpen: () => {
        console.log("Connected to Geofence Alert WebSocket!");
        setIsWebSocket(true);
      },

      onMessage: (payload) => {
        dispatchTelemetryAlert(payload, (alertPayload) => {
          navigate("/live-map-and-alerts", {
            state: {
              trackAlert: alertPayload,
            },
          });
        });
      },

      onError: (error) => {
        console.error("Geofence Alert WebSocket error:", error);
        setIsWebSocket(false);
        dispatchTelemetryAlert({
          event_type: "isEntry",
          title: "Geofence Alert WebSocket",
          message: `Please wait for a while Geofence Alert WebSocket will be connected`,
        });
      },

      onClose: () => {
        console.log("Geofence Alert WebSocket disconnected");
        setIsWebSocket(false);
      },
    });

    return unsubscribe;
  }, [navigate, setIsWebSocket]);

  return null;
}

export default function App() {
  const [isWebSocket, setIsWebSocket] = useState(false);
  const [healthStatus, setHealthStatus] = useState("checking"); // "checking" | "healthy" | "unhealthy"
  const [healthError, setHealthError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

useEffect(() => {
    let ignore = false;

    async function verifyHealth() {
      try {
        const data = await usersApi.healthCheck();
        if (ignore) return;

        if (data?.status  && data.status !== "UP") {
          setHealthStatus("unhealthy");
          setHealthError(
            data.message || `Server reported status: ${data.status}`
          );
          return;
        }

        setHealthStatus("healthy");
        setHealthError("");
      } catch (error) {
        if (ignore) return;
        console.error("Health check failed:", error);
        setHealthStatus("unhealthy");
        setHealthError(
          error?.response?.data?.message ||
            error?.message ||
            "Unable to reach GeoFleet backend service."
        );
      }
    }

    verifyHealth();

    return () => {
      ignore = true;
    };
  }, [retryCount]);

  const handleRetry = () => {
    setHealthError("");
    setHealthStatus("checking");
    setRetryCount((count) => count + 1);
  };

  // 1. Checking backend health
  if (healthStatus === "checking") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="w-8 h-8 border-4 border-secondary border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium">Connecting to GeoFleet server...</p>
      </div>
    );
  }

  // 2. Backend is down / unhealthy
  if (healthStatus === "unhealthy") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-100 text-red-800 text-sm font-medium">
          <span className="w-2 h-2 rounded-full bg-red-600" />
          <span>Service Offline</span>
        </div>

        <h1 className="text-xl font-semibold">GeoFleet Backend Unavailable</h1>
        <p className="max-w-md text-sm opacity-80">{healthError}</p>

        <button
          type="cursor-pointer button"
          onClick={handleRetry}
          className="px-4 py-2 rounded-lg bg-secondary text-white text-sm font-medium hover:opacity-90"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  // 3. Backend is healthy -> mount WebSocket listener & routes
  return (
    <BrowserRouter>
      <GlobalAlertListener setIsWebSocket={setIsWebSocket} />

      <ToastContainer
        position="top-right"
        newestOnTop
        closeOnClick={false}
        pauseOnHover
        theme="light"
      />

      <Routes>
        <Route element={<GeoFleetLayout isWebSocket={isWebSocket} />}>
          <Route index element={<Navigate to="/geofences" replace />} />
          <Route path="live-map-and-alerts" element={<GeoFleetSimulator />} />
          <Route path="geofences" element={<GeoFleetDashboard />} />
          <Route path="vehicles" element={<GeoFleetVehicles />} />
          <Route path="history" element={<GeoFleetAlerts />} />
          <Route path="alert" element={<AlertPage />} />
          <Route path="*" element={<Navigate to="/geofences" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}