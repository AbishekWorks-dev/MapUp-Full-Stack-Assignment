import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import LiveVehicleMap from "../components/LiveVehicleMap";
import VehicleTracking from "../components/live-map/VehicleTracking";
import { usersApi } from "../service/api";
import { dispatchTelemetryAlert } from "../components/dispatchTelemetryAlert";

export default function GeoFleetSimulator() {
  // Simulation state

  // Telemetry & response state
  const location = useLocation();
  const [trackAlert, setTrackAlert] = useState(
    location.state?.trackAlert || null,
  );
  // const trackAlert = location.state?.trackAlert;
  const [trackedVehicleId, setTrackedVehicleId] = useState(
    trackAlert?.vehicle?.vehicle_id || "",
  );
  // const trackedVehicleId = trackAlert?.vehicle?.vehicle_id;

  const [historyResult, setHistoryResult] = useState({
    vehicleId: null,
    points: [],
    error: "",
    loading: false,
  });

  const [vehicleList, setVehicleList] = useState([]);
  console.log("trackAlert", trackAlert);
  console.log("trackedVehicleId", trackedVehicleId);
  useEffect(() => {
    let cancelled = false;
    if (trackedVehicleId) {
      const fetchVehicleHistory = async () => {
        setHistoryResult({
          vehicleId: trackedVehicleId,
          points: [],
          error: "",
          loading: true,
        });

        try {
          const response =
            await usersApi.getVehicleLocationHistory(trackedVehicleId);

          if (cancelled) return;

          const history = response?.data?.history || [];

          const points = history
            .filter((point) => {
              const lat = Number(point.latitude);
              const lng = Number(point.longitude);

              return (
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                lat >= -90 &&
                lat <= 90 &&
                lng >= -180 &&
                lng <= 180
              );
            })
            .map((point, index) => ({
              pointNumber: index + 1,
              latitude: Number(point.latitude),
              longitude: Number(point.longitude),
              timestamp: point.timestamp,
            }));
          if (location.state === null) {
            const data = {
              state: {
                trackAlert: {
                  

                  vehicle: {
                    vehicle_id: response?.data?.vehicle?.vehicle_id,
                    vehicle_number: response?.data?.vehicle?.vehicle_number,
                    // driver_name: alert.driver,
                  },

                  // geofence: {
                  //   geofence_id: Number(alert.geofenceId),
                  //   geofence_name: alert.geofenceName,
                  //   category: alert.category,
                  // },

                  location: {
                    latitude: points?.[0]?.latitude,
                    longitude: points?.[0]?.longitude,
                  },

                  timestamp: points?.[0]?.timestamp,
                },
              },
            };
            setTrackAlert(data.state.trackAlert);
          }
          setHistoryResult({
            vehicleId: trackedVehicleId,
            points,
            error: "",
            loading: false,
          });
        } catch (error) {
          if (cancelled) return;

          console.error("Vehicle history API failed:", error);

          setHistoryResult({
            vehicleId: trackedVehicleId,
            points: [],
            error: "Unable to load vehicle movement history",
            loading: false,
          });
        }
      };

      fetchVehicleHistory();
    }
    return () => {
      cancelled = true;
    };
  }, [trackedVehicleId, location]);

  useEffect(() => {
    if (location.state === null) {
      const fetchVehicle = async () => {
        try {
          const res = await usersApi.vehiclesList();
          //data.vehicles
          const data = res?.data?.vehicles?.map((d) => ({
            vehicle_id: d?.id,
            vehicle_number: d?.vehicle_number,
            driverName: d?.driver_name,
          }));
          setVehicleList(data);
        } catch (e) {
          dispatchTelemetryAlert({
            event_type: "Error",
            title: "Failed to Get Vehicle List ",
            message: `Please Try to Refresh to Get the Vehicles List and History`,
          });
          console.error(e);
        }
      };
      fetchVehicle();
    }
  }, [location]);

  const historyPoints =
    historyResult.vehicleId === trackedVehicleId ? historyResult.points : [];

  const historyError =
    historyResult.vehicleId === trackedVehicleId ? historyResult.error : "";

  const historyLoading =
    historyResult.vehicleId === trackedVehicleId && historyResult.loading;
  const [selectedHistoryPoint, setSelectedHistoryPoint] = useState(null);

  const vehicleLatitude = Number(trackAlert?.location?.latitude);
  const vehicleLongitude = Number(trackAlert?.location?.longitude);

  return (
    <div className="bg-surface font-body-md text-body-md text-on-surface min-h-screen">
      <div>
        <main className="relative pt-16 bg-surface min-h-screen w-full px-space-xl py-space-lg pt-18">
          <div className="flex flex-col w-full gap-space-lg">
            {/* Two-Column Simulator Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg items-start">
              {/* LEFT COLUMN - Interactive Spatial Simulation Canvas */}
              <div className="xl:col-span-8 flex flex-col gap-space-md">
                <div
                  id="map-canvas-container"
                  className="relative w-full h-[680px] bg-[#0c192c] rounded-xl overflow-hidden shadow-lg select-none"
                >
                  <LiveVehicleMap
                    latitude={vehicleLatitude}
                    longitude={vehicleLongitude}
                    vehicleNumber={trackAlert?.vehicle?.vehicle_number}
                    driverName={trackAlert?.vehicle?.driver_name}
                    timestamp={trackAlert?.timestamp}
                    geofenceId={trackAlert?.geofence?.geofence_id}
                    vehicleId={trackedVehicleId}
                    // Shared GPS history
                    historyPoints={historyPoints}
                    historyLoading={historyLoading}
                    historyError={historyError}
                    // Shared selected GPS point
                    selectedHistoryPoint={selectedHistoryPoint}
                    onSelectHistoryPoint={setSelectedHistoryPoint}
                  />

                  {/* Vehicle location information */}
                  {trackAlert && (
                    <div className="absolute top-4 left-4 z-[1000] pointer-events-none">
                      <div className="bg-[#061623]/90 backdrop-blur-md text-white px-4 py-3 rounded-lg shadow-lg">
                        <div className="text-xs text-secondary-container uppercase font-semibold">
                          Tracking vehicle
                        </div>

                        <div className="font-mono font-bold mt-1">
                          {trackAlert.vehicle?.vehicle_number}
                        </div>

                        <div className="text-xs text-gray-300 mt-1">
                          {trackAlert.geofence?.geofence_name}
                        </div>

                        <div className="text-xs text-gray-300 mt-1">
                          {trackAlert.event_type?.toUpperCase()} EVENT
                        </div>

                        <div className="text-xs text-gray-300 mt-1">
                          {Number(trackAlert?.location?.latitude).toFixed(5)}°
                          N,{" "}
                          {Number(trackAlert?.location?.longitude).toFixed(5)}°
                          E
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Map Interaction Crosshair Guide Hint (Bottom Left) */}
                  <div className="absolute bottom-4 left-4 pointer-events-none">
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#061623]/85 text-primary-fixed font-label-sm text-label-sm backdrop-blur-sm">
                      <span className="material-symbols-outlined text-[16px] text-secondary-container">
                        touch_app
                      </span>
                      <span>Click canvas to relocate instantaneously</span>
                    </div>
                  </div>

                  {/* Interactive Directional D-Pad & Stride Slider (Bottom Right Overlay) */}
                </div>

                {/* Map Legend & Coordinate Quick Reference Bar */}
                <div className="flex flex-wrap items-center justify-between gap-space-md px-space-md py-space-sm bg-surface-container-lowest rounded-xl shadow-sm">
                  <div className="flex items-center gap-space-lg flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-secondary-container opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        Devlivery Zone
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-[#ed8936] opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        Toll Zone
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-[#15803d] opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        Customer Zone
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-error opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        Restricted Zone
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-on-surface-variant">
                    <span>
                      Projection:{" "}
                      <strong className="text-primary font-semibold">
                        EPSG:4326 (WGS84)
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN - Control Deck & Telemetry Inspector */}

              <div className="xl:col-span-4 flex flex-col gap-space-md">
                <VehicleTracking
                  vehicleId={trackedVehicleId}
                  vehicleNumber={trackAlert?.vehicle?.vehicle_number}
                  driverName={trackAlert?.vehicle?.driver_name}
                  latitude={vehicleLatitude}
                  longitude={vehicleLongitude}
                  timestamp={trackAlert?.timestamp}
                  // Shared GPS history
                  historyPoints={historyPoints}
                  historyLoading={historyLoading}
                  historyError={historyError}
                  // Shared selected GPS point
                  selectedHistoryPoint={selectedHistoryPoint}
                  onSelectHistoryPoint={setSelectedHistoryPoint}
                  vehicleList={vehicleList}
                  isRedirect={location.state === null ? false : true}
                  setTrackedVehicleId={setTrackedVehicleId}
                  setTrackAlert={setTrackAlert}
                />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
