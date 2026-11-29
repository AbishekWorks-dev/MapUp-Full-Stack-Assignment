import { useState, useMemo, useEffect } from "react";
import { usersApi } from "../service/api";
import { dispatchTelemetryAlert } from "../components/dispatchTelemetryAlert";
import { formatDateTime, formatNsToMsString } from "../utils/dateAndTime";
import { useNavigate } from "react-router";

export default function AlertPage() {
  const navigate = useNavigate();
  // Filter states
  const [geofences, setGeofences] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [geofenceFilter, setGeofenceFilter] = useState("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  // Toast state
  const [toast, setToast] = useState(null);

  const showToast = (title, desc) => {
    setToast({ title, desc });
  };

  //API Calls

  const [alerts, setAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState("");

  //KPI Cards

  const [totalAlerts, setTotalAlerts] = useState(0);
  const [engineLatency, setEngineLatency] = useState(0);
  const [timeNs, setTimeNs] = useState("0");
  const monitoredGeofences = new Set(alerts.map((alert) => alert.geofenceId))
    .size;

  const vehiclesInAlertHistory = new Set(alerts.map((alert) => alert.vehicle))
    .size;
  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        setAlertsLoading(true);
        setAlertsError("");

        // const response = await usersApi.getAlerts();
        const [geofenceResponse, vehicleResponse, response] = await Promise.all(
          [
            usersApi.geofencesList(),
            usersApi.vehiclesList(),
            usersApi.getAlerts(),
          ],
        );
        // Geofences API returns a GeoJSON FeatureCollection.
        setGeofences(geofenceResponse.data.features || []);

        // Vehicles API returns an array inside data.vehicles.
        setVehicles(vehicleResponse.data.vehicles || []);

        const apiAlerts = response.data?.data?.alerts ?? [];
        setTotalAlerts(response.data?.data?.count ?? apiAlerts.length);

        const apiTimeNs = Number(response.data?.time_ns ?? 0);

        setTimeNs(Number(apiTimeNs));
        setEngineLatency(apiTimeNs / 1_000_000);
        const total = apiAlerts.length;

        const formattedAlerts = apiAlerts.map((item, index) => ({
          id: item.alert_id,
          vehicle_id: item?.vehicle?.vehicle_id,
          shortId: `${item.alert_id.slice(0, 13)}...`,
          seq: `#${String(total - index).padStart(4, "0")}`,
          vehicle: item.vehicle?.vehicle_number ?? "Unknown",
          driver: item.vehicle?.driver_name ?? "Unknown",
          geofenceId: String(item.geofence?.geofence_id ?? ""),
          geofenceName: item.geofence?.geofence_name ?? "Unknown",
          geofenceMeta: `ID: ${item.geofence?.geofence_id ?? "-"} • ${item.geofence?.category ?? "Unknown"}`,
          event: item.event_type?.toUpperCase() ?? "UNKNOWN",
          coords: `${Number(item.location?.latitude).toFixed(4)}, ${Number(item.location?.longitude).toFixed(4)}`,
          timestamp: item.created_at
            ? formatDateTime(item.created_at)
            : "Unknown",
          category: item?.geofence?.category,
          latitude: item.location?.latitude,
          longitude: item.location?.longitude,
          createdAt: item?.created_at,
        }));

        setAlerts(formattedAlerts);
      } catch (error) {
        console.error("Failed to fetch alerts:", error);
        setAlertsError("Unable to load alerts from the server.");
        dispatchTelemetryAlert({
          event_type: "error",
          title: "Unable to load alerts from the server",
          message: `Unable to load alerts from the server.`,
        });
      } finally {
        setAlertsLoading(false);
      }
    };

    fetchAlerts();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Filtered rows
  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        alert.id.toLowerCase().includes(q) ||
        alert.vehicle.toLowerCase().includes(q) ||
        alert.driver.toLowerCase().includes(q) ||
        alert.geofenceName.toLowerCase().includes(q);
      const matchesGeofence =
        geofenceFilter === "all" || alert.geofenceId === geofenceFilter;
      const matchesVehicle =
        vehicleFilter === "all" || alert.vehicle_id === vehicleFilter;
      const matchesEvent = eventFilter === "all" || alert.event === eventFilter;

      return matchesSearch && matchesGeofence && matchesVehicle && matchesEvent;
    });
  }, [searchQuery, geofenceFilter, vehicleFilter, eventFilter, alerts]);
  console.log("filteredAlerts",filteredAlerts)
  const handleCopyText = (text, label = "Copied to clipboard.") => {
    navigator.clipboard?.writeText(text);
    showToast("Copied", label);
  };

  const handleExportJson = () => {
    if (filteredAlerts.length === 0) {
      showToast("No Data", "There are no alerts to export.");
      return;
    }

    const exportData = filteredAlerts.map((alert) => ({
      alert_id: alert.id,
      vehicle_number: alert.vehicle,
      driver_name: alert.driver,
      geofence_id: Number(alert.geofenceId),
      geofence_name: alert.geofenceName,
      event_type: alert.event.toLowerCase(),
      latitude: Number(alert.coords.split(",")[0]),
      longitude: Number(alert.coords.split(",")[1]),
      created_at: alert.timestamp,
    }));

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const date = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = `geofence-alerts-${date}.json`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);

    showToast(
      "Export Successful",
      `Exported ${exportData.length} alert records.`,
    );
  };

  const handleTrackMap = (alert) => {
    dispatchTelemetryAlert({
      event_type: "success",
      title: "Redirected to Live Map",
      message: `Get the records of Vehicle ${alert.vehicle}  Location.`,
    });
    navigate("/live-map-and-alerts", {
      state: {
        trackAlert: {
          event_id: alert.id,
          event_type: alert.event.toLowerCase(),

          vehicle: {
            vehicle_id: alert.vehicle_id,
            vehicle_number: alert.vehicle,
            driver_name: alert.driver,
          },

          geofence: {
            geofence_id: Number(alert.geofenceId),
            geofence_name: alert.geofenceName,
            category: alert.category,
          },

          location: {
            latitude: alert.latitude,
            longitude: alert.longitude,
          },

          timestamp: alert.createdAt,
        },
      },
    });
  };

  return (
    <div>
      {alertsLoading ? (
        <main>
          <p>Loading....</p>
        </main>
      ) : alertsError ? (
        <main>
          <p>{alertsError}</p>
        </main>
      ) : (
        <main className="p-2 pt-22 flex flex-col gap-6 flex-1 max-w-[1600px] w-full mx-auto min-h-screen">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-extrabold text-[#0a2463] tracking-tight">
                  Live Alert Stream &amp; Violation Log
                </h1>
              </div>
              <p className="text-sm text-slate-500 font-['Inter',sans-serif]">
                Real-time telemetry event stream &amp; geofence boundary
                transition logs dispatched by edge transponders.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0a2463] hover:bg-blue-900 text-white font-bold text-xs shadow-sm hover:shadow transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {" "}
                  download
                </span>
                <span>Export JSON</span>
              </button>
            </div>
          </div>

          {/* 2. METRIC KPI CARDS (4 COLUMNS GRID) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* KPI 1 */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[140px] hover:border-blue-300 transition-all">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Total Alerts Logged
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[#0a2463]">
                      {totalAlerts}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      events
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                  <span className="material-symbols-outlined text-[22px]">
                    notifications_active
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500 font-medium font-['Inter',sans-serif]">
                  API count parameter
                </span>
                <span className="font-bold text-emerald-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  100% Synced
                </span>
              </div>
            </div>

            {/* KPI 2 */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[140px] hover:border-blue-300 transition-all">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Monitored Geofences
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[#0a2463]">
                      {monitoredGeofences}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      Active Zones
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
                  <span className="material-symbols-outlined text-[22px]">
                    share_location
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span
                  className="text-slate-500 font-medium truncate max-w-[170px]"
                  title="Test Zone A, Mysure Bank, Downtown"
                >
                  {`${alerts?.[0]?.geofenceName} , + ${monitoredGeofences > 2 ? monitoredGeofences - 1 : ""}`}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 font-semibold font-mono text-[11px]">
                  {`${monitoredGeofences} Polygons`}
                </span>
              </div>
            </div>

            {/* KPI 3 */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[140px] hover:border-blue-300 transition-all">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Active Fleet Units
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[#0a2463]">
                      {vehiclesInAlertHistory}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      Monitored
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                  <span className="material-symbols-outlined text-[22px]">
                    local_shipping
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span
                  className="text-slate-500 font-medium truncate max-w-[170px]"
                  title="TN-02-AB-9999, TN01AB1234, etc."
                >
                  {`${alerts?.[0]?.vehicle} , + ${vehiclesInAlertHistory > 2 ? vehiclesInAlertHistory - 1 : ""}`}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold font-mono text-[11px]">
                  GPS Linked
                </span>
              </div>
            </div>

            {/* KPI 4 */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[140px] hover:border-blue-300 transition-all">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Engine Latency
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-blue-600 font-mono">
                      {engineLatency}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      ms
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                  <span className="material-symbols-outlined text-[22px]">
                    speed
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500 font-mono text-[11px]">
                  {formatNsToMsString(timeNs)}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[11px]">
                  PostGIS Engine
                </span>
              </div>
            </div>
          </div>

          {/* 3. FILTER TOOLBAR */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              {/* Search */}
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search alert UUID, vehicle, or zone..."
                  className="w-full h-10 pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              {/* Geofence Dropdown */}
              <div className="relative min-w-[190px]">
                <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px] pointer-events-none">
                  share_location
                </span>
                <select
                  value={geofenceFilter}
                  onChange={(e) => setGeofenceFilter(e.target.value)}
                  className="w-full h-10 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                >
                  <option value="all"> {`All Geofences (${geofences.length})`}</option>
                  {geofences.map((feature) => (
                    <option
                      key={feature.properties.id}
                      value={feature.properties.id}
                    >
                      {feature.properties.name}
                    </option>
                  ))}
                  {/* <option value="12">Test Zone A</option>
                  <option value="2">Mysure Bank Delivery Zone</option>
                  <option value="1">Downtown Delivery Zone</option> */}
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-slate-400 text-[16px] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Vehicle Dropdown */}
              <div className="relative min-w-[190px]">
                <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px] pointer-events-none">
                  local_shipping
                </span>
                <select
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value)}
                  className="w-full h-10 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                >
                  <option value="all">{`All Vehicles (${vehicles?.length})`}</option>

                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.vehicle_number} - {vehicle.driver_name}
                    </option>
                  ))}
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-slate-400 text-[16px] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Event Type Dropdown */}
              <div className="relative min-w-[150px]">
                <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px] pointer-events-none">
                  filter_list
                </span>
                <select
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  className="w-full h-10 pl-9 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                >
                  <option value="all">All Events</option>
                  <option value="ENTRY">ENTRY (Arrival)</option>
                  <option value="EXIT">EXIT (Departure)</option>
                </select>
                <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-slate-400 text-[16px] pointer-events-none">
                  expand_more
                </span>
              </div>
            </div>
          </div>

          {/* 4. MAIN DATA TABLE CONTAINER */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed min-w-[1000px]">
                <colgroup>
                  <col className="w-[14%]" />
                  <col className="w-[20%]" />
                  <col className="w-[20%]" />
                  <col className="w-[11%]" />
                  <col className="w-[14%]" />
                  <col className="w-[14%]" />
                  <col className="w-[17%]" />
                </colgroup>
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider h-11">
                    <th className="px-5 py-2.5">Alert ID</th>
                    <th className="px-5 py-2.5">Vehicle &amp; Driver</th>
                    <th className="px-5 py-2.5">Geofence</th>
                    <th className="px-5 py-2.5 text-center">Event</th>
                    <th className="px-5 py-2.5">Coordinates</th>
                    <th className="px-5 py-2.5">Timestamp</th>
                    <th className="px-5 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm font-['Inter',sans-serif] text-slate-700">
                  {filteredAlerts.map((alert) => (
                    <tr
                      key={alert.id}
                      className="hover:bg-blue-50/40 transition-colors group"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 font-mono text-xs text-[#0a2463] font-bold">
                          <span className="truncate">{alert.shortId}</span>
                          <button
                            type="button"
                            title="Copy Full UUID"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyText(
                                alert.id,
                                `Copied UUID ${alert.shortId}`,
                              );
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-blue-600 rounded transition-opacity cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px] ">
                              content_copy
                            </span>
                          </button>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
                          seq: {alert.seq}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                            <span className="material-symbols-outlined text-[16px]">
                              local_shipping
                            </span>
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-bold text-xs text-slate-900 truncate">
                              {alert.vehicle}
                            </span>
                            <span className="text-[11px] text-slate-500 truncate">
                              {alert.driver}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex flex-col min-w-0">
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {alert.geofenceName}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono">
                            {alert.geofenceMeta}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-center">
                        {alert.event === "ENTRY" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="material-symbols-outlined text-[13px]">
                              login
                            </span>
                            ENTRY
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="material-symbols-outlined text-[13px]">
                              logout
                            </span>
                            EXIT
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1 text-xs font-mono text-slate-700">
                          <span className="material-symbols-outlined text-[14px] text-slate-400">
                            pin_drop
                          </span>
                          <span>{alert.coords}</span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-xs text-slate-500 font-mono">
                        {alert.timestamp}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              handleTrackMap(alert);
                            }}
                            className="px-4 py-2 rounded-xl bg-[#0a2463] hover:bg-blue-900 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              near_me
                            </span>
                            <span>Track on Map</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredAlerts.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center text-xs text-slate-500"
                      >
                        No alert records match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* 5. TABLE FOOTER & PAGINATION */}
            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                <span className="font-medium">
                  Showing <span className="font-bold text-slate-900">1</span> to{" "}
                  <span className="font-bold text-slate-900">
                    {filteredAlerts.length}
                  </span>{" "}
                  of <span className="font-bold text-slate-900">33</span> alerts
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 font-semibold hover:bg-slate-100 disabled:opacity-40 transition-colors inline-flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    chevron_left
                  </span>
                  <span>Previous</span>
                </button>

                {[1, 2, 3, 4, 5].map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={
                      currentPage === page
                        ? "w-8 h-8 rounded-lg bg-[#0a2463] text-white font-bold flex items-center justify-center shadow-xs"
                        : "w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 flex items-center justify-center transition-colors"
                    }
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={currentPage === 5}
                  onClick={() => setCurrentPage((p) => Math.min(5, p + 1))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 transition-colors inline-flex items-center gap-1"
                >
                  <span>Next</span>
                  <span className="material-symbols-outlined text-[15px]">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>
          </div>
        </main>
      )}
      {/* 9. TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 p-4 rounded-xl bg-[#0a2463] text-white shadow-xl border-l-4 border-blue-400 transition-all">
          <span className="material-symbols-outlined text-emerald-400 text-[22px]">
            check_circle
          </span>
          <div className="flex flex-col">
            <span className="text-xs font-bold">{toast.title}</span>
            <span className="text-xs text-blue-200">{toast.desc}</span>
          </div>
        </div>
      )}
    </div>
  );
}
