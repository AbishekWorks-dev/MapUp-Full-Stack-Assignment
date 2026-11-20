import { useEffect, useState, useCallback } from "react";
import { Marker, Popup } from "react-leaflet";

export function LiveVehiclesMap({
  createVehicleIcon,
  setSimulate,
  isSimulate,
}) {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 1. Fetch initial vehicle list from your Go backend REST API on mount
  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL || "http://localhost:8080"}/api/vehicles`,
        );
        if (!response.ok) throw new Error("Failed to fetch vehicles");
        const data = await response.json();
        setVehicles(data); // Expects array of vehicle objects with id, position [lat, lng], speed, status
        setLoading(false);
      } catch (err) {
        console.error("Error fetching vehicles:", err);
        setError(err.message);
        setLoading(false);
      }
    };

    fetchVehicles();
  }, []);

  // 2. Handle incoming real-time WebSocket updates from your Go server
  const handleWebSocketMessage = useCallback((event) => {
    try {
      const incoming = JSON.parse(event.data);
      console.log("incoming", incoming);
      if (incoming.deviceId && incoming.lat && incoming.lng) {
        setVehicles((prevVehicles) => {
          // ✅ FIX: Use incoming.deviceId instead of device_id
          const exists = prevVehicles.some((v) => v.id === incoming.deviceId);

          if (exists) {
            // Update existing vehicle position and status
            return prevVehicles.map((v) =>
              v.id === incoming.deviceId
                ? {
                    ...v,
                    latitude: incoming.lat,
                    longitude: incoming.lng,
                    status:
                      incoming.type === "GEOFENCE_BREACH"
                        ? "warning"
                        : "normal",
                    speed:
                      incoming.speed ||
                      v.speed ||
                      Math.floor(Math.random() * (100 - 20 + 1)) + 20,
                  }
                : v,
            );
          } else {
            // Add new vehicle if it just appeared
            return [
              ...prevVehicles,
              {
                id: incoming.deviceId,
                latitude: incoming.lat,
                longitude: incoming.lng,
                speed:
                  incoming.speed ||
                  Math.floor(Math.random() * (100 - 20 + 1)) + 20,
                status:
                  incoming.type === "GEOFENCE_BREACH" ? "warning" : "normal",
              },
            ];
          }
        });
      }
    } catch (err) {
      console.error("Failed to parse WebSocket telemetry:", err);
    }
  }, []);

  // 3. Setup WebSocket connection
  useEffect(() => {
    if (isSimulate) {
      const wsUrl = import.meta.env.VITE_WS_URL || "ws://localhost:8080/ws";
      const ws = new WebSocket(wsUrl);

      ws.onmessage = handleWebSocketMessage;

      return () => {
        ws.close();
      };
    }
  }, [handleWebSocketMessage, isSimulate]);
  console.error("error LiveVehiclesMap", error);
  console.log("vehicles", vehicles);
  return (
    <>
      {vehicles?.map((vehicle) => (
        <Marker
          key={vehicle.id}
          position={[vehicle.latitude, vehicle.longitude]}
          icon={createVehicleIcon(vehicle.status)}
        >
          <Popup>
            <div className="text-slate-900">
              <strong>{vehicle.id}</strong>
              <br />
              Speed: {vehicle.speed || 50} km/h
              <br />
              Status:{" "}
              <span
                className={
                  vehicle.status === "warning"
                    ? "text-red-600 font-bold"
                    : "text-emerald-600"
                }
              >
                {vehicle.status}
              </span>
            </div>
          </Popup>
        </Marker>
      ))}

      {/* Footer Readouts updated with live vehicle length */}
      <div className="gm-map-bottom">
        <div className="gm-map-readout">
          <span>
            PROJECTION <b>EPSG:3857</b>
          </span>
          <span>{vehicles.length} LIVE UNITS</span>
        </div>
        <div className="gm-bound-units">
          <i />
          <span>
            Tracking feed:{" "}
            <b>
              {loading ? "Connecting..." : `${vehicles.length} active vehicles`}
            </b>
          </span>
        </div>
      </div>
    </>
  );
}
