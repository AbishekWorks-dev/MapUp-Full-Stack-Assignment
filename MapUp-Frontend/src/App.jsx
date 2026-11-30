import { useEffect, useState } from "react";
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
import TestSim from "./pages/TestSim.jsx";

function GlobalAlertListener({setIsWebSocket}) {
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
      },
    });

    return unsubscribe;
  }, [navigate]);

  return null;
}
export default function App() {
  const [isWebSocket, setIsWebSocket] = useState(false);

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
        <Route element={<GeoFleetLayout isWebSocket={isWebSocket}/>}>
          <Route index element={<Navigate to="/geofences" replace />} />
          <Route path="live-map-and-alerts" element={<GeoFleetSimulator />} />
          <Route path="geofences" element={<GeoFleetDashboard />} />
          <Route path="vehicles" element={<GeoFleetVehicles />} />
          <Route path="history" element={<GeoFleetAlerts />} />
          <Route path="alert" element={<AlertPage />} />
          <Route path="test" element={<TestSim />} />
          <Route path="*" element={<Navigate to="/geofences" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
