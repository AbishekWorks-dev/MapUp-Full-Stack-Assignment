import { useEffect, useMemo, useState } from "react";
import { usersApi } from "../service/api";
import { dispatchTelemetryAlert } from "../components/dispatchTelemetryAlert";
import { formatDateTime, formatNsToMsString } from "../utils/dateAndTime";

const EVENT_OPTIONS = ["entry", "exit", "both"];

export default function GeoFleetAlerts() {
  // Configure rule form state
  const [selectedGeofence, setSelectedGeofence] = useState(
    "GF-101|North Logistics Hub",
  );
  const [selectedVehicle, setSelectedVehicle] = useState("ALL");
  const [eventType, setEventType] = useState("entry");
  const [showSaveFeedback, setShowSaveFeedback] = useState(false);

  // Alert rules state & filters
  const [rules, setRules] = useState([]);
  const [isLoadingRules, setIsLoadingRules] = useState(true);
  const [rulesError, setRulesError] = useState("");
  const [ruleGeofenceFilter, setRuleGeofenceFilter] = useState("");
  const [ruleVehicleFilter, setRuleVehicleFilter] = useState("");

  // Violation history state & pagination
  const [histVehicle, setHistVehicle] = useState("");
  const [histGeofence, setHistGeofence] = useState("");
  const [histStart, setHistStart] = useState("");
  const [histEnd, setHistEnd] = useState("");
  const [histLimit, setHistLimit] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isHistoryError, setHistoryError] = useState("");
  const [historyData, setHistoryData] = useState([]);
  const [historyTimeNs, setHistoryTimeNs] = useState(0);
  const [latest24hCount, setLatest24hCount] = useState(0);
  const [previous24hCount, setPrevious24hCount] = useState(0);
  /////////////////////////////////////////////////////////

  const [geofences, setGeofences] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  function mapGeofenceRules(rules = []) {
    if (!Array.isArray(rules)) {
      return [];
    }

    return rules.map((rule) => ({
      id: rule.alert_id,

      geofenceId: String(rule.geofence_id),
      geofence: rule.geofence_name,

      vehicleId: rule?.vehicle_id ?? "ALL",
      vehicle: rule.vehicle_number
        ? `${rule.vehicle_number}`
        : "All Vehicles",

      eventType: rule.event_type,

      status: rule.status === 'active' ? "Active" : "Paused",

      createdAt: formatDateTime(rule.created_at),
    }));
  }
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        setIsLoadingOptions(true);
        setOptionsError("");

        const [geofenceResponse, vehicleResponse] = await Promise.all([
          usersApi.geofencesList(),
          usersApi.vehiclesList(),
        ]);
        // Geofences API returns a GeoJSON FeatureCollection.
        setGeofences(geofenceResponse.data.features || []);

        // Vehicles API returns an array inside data.vehicles.
        setVehicles(vehicleResponse.data.vehicles || []);
      } catch (error) {
        console.error("Failed to load alert configuration options:", error);
        setOptionsError("Unable to load geofences and vehicles.");
      } finally {
        setIsLoadingOptions(false);
      }
    };

    fetchOptions();
  }, []);
  useEffect(() => {
    const fetchAlertRules = async () => {
      try {
        setIsLoadingRules(true);
        setRulesError("");

        const response = await usersApi.getAlertRules();


        setRules(mapGeofenceRules(response.alerts));
      } catch (error) {
        console.error("Failed to fetch alert rules:", error);
        setRulesError("Unable to load configured alert rules.");
        dispatchTelemetryAlert({
          event_type: "error",
          title: "Failed to Get the Alerts",
          message: `Failed to Get the Alerts , please Try again.`,
        });
      } finally {
        setIsLoadingRules(false);
      }
    };

    fetchAlertRules();
  }, []);
  useEffect(() => {
    const fetchViolationHistory = async () => {
      try {
        setIsLoadingHistory(true);
        setHistoryError("");

        const response = await usersApi.getViolationHistory({
          limit: 500,
        });

        if (!response.success) {
          throw new Error(
            response.error || "Failed to fetch violation history",
          );
        }
        setHistoryData(response.data.history || []);
        setHistoryTimeNs(+response.time_ns || 0);
      } catch (error) {
        console.error("Violation History Error:", error);
        setHistoryError("Unable to load violation history.");
      } finally {
        setIsLoadingHistory(false);
      }
    };

    fetchViolationHistory();

    const fetchViolationVelocity = async () => {
      try {
        const response = await usersApi.getViolationVelocity();

        if (response.success) {
          setLatest24hCount(response.data.latest_24h_count);
          setPrevious24hCount(response.data.previous_24h_count);
        }
      } catch (error) {
        console.error("Failed to fetch violation velocity:", error);
      }
    };
    fetchViolationVelocity();
  }, []);
  useEffect(() => {
    if (!showSaveFeedback) return;
    const timer = setTimeout(() => setShowSaveFeedback(false), 2200);
    return () => clearTimeout(timer);
  }, [showSaveFeedback]);

  const filteredRules = useMemo(() => {
    return rules.filter(
      (r) =>
        (!ruleGeofenceFilter || r.geofenceId === ruleGeofenceFilter) &&
        (!ruleVehicleFilter || r.vehicleId === ruleVehicleFilter),
    );
  }, [rules, ruleGeofenceFilter, ruleVehicleFilter]);

  const filteredHistory = useMemo(() => {
    if (!Array.isArray(historyData)) {
      return [];
    }

    return historyData.filter((h) => {
      if (!h?.timestamp) {
        return false;
      }

      const matchesVehicle =
        !histVehicle || h.vehicle?.vehicle_id === histVehicle;
      const matchesGeofence =
        !histGeofence || h.geofence?.geofence_id === Number(histGeofence);

      const datePart = h.timestamp.slice(0, 10);

      const startDate = histStart ? histStart.slice(0, 10) : "";
      const endDate = histEnd ? histEnd.slice(0, 10) : "";

      const matchesStart = !startDate || datePart >= startDate;
      const matchesEnd = !endDate || datePart <= endDate;

      return matchesVehicle && matchesGeofence && matchesStart && matchesEnd;
    });
  }, [histVehicle, histGeofence, histStart, histEnd, historyData]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / histLimit));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * histLimit;
  const pagedHistory = useMemo(
    () => filteredHistory.slice(startIdx, startIdx + histLimit),
    [filteredHistory, startIdx, histLimit],
  );
  const breachVelocity =
    previous24hCount > 0
      ? ((latest24hCount - previous24hCount) / previous24hCount) * 100
      : null;
  const handleRuleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        geofence_id: Number(selectedGeofence),
        vehicle_id: selectedVehicle === "ALL" ? null : selectedVehicle,
        event_type: eventType,
      };

      const response = await usersApi.configureAlert(payload);

      if (!response.success) {
        throw new Error(response.error || "Failed to configure alert");
      } else {
        dispatchTelemetryAlert({
          event_type: "success",
          title: "Sucessfully Configure Alert Rule",
          message: `Sucessfully Configure Alert Rule Please Check the Configured Alert Rules Table`,
        });
        const response = await usersApi.getAlertRules();

        if (response.alerts?.length <= 0 || !response.alerts) {
          dispatchTelemetryAlert({
            event_type: "error",
            title: "Failed to Get the Alerts",
            message: `Failed to Get the Alerts , please Try again.`,
          });
          throw new Error(response.error || "Failed to fetch alert rules");
        }

        setRules(mapGeofenceRules(response?.alerts));
      }

      setShowSaveFeedback(true);
    } catch (error) {
      console.error("Configure Alert Error:", error);
      dispatchTelemetryAlert({
        event_type: "error",
        title: "Failed to Configure Alert Rule",
        message: `Failed to Configure Alert Rule , please Try again.`,
      });
      // Display the error using your existing toast/feedback mechanism.
    }
  };
  const ruleGeofences = [
    ...new Map(
      rules.map((rule) => [
        rule.geofenceId,
        { id: rule.geofenceId, name: rule.geofence },
      ]),
    ).values(),
  ];

  const ruleVehicles = [
    ...new Map(
      rules
        .filter((rule) => rule.vehicleId !== "ALL")
        .map((rule) => [
          rule.vehicleId,
          { id: rule.vehicleId, name: rule.vehicle },
        ]),
    ).values(),
  ];
  return (
    <div>
      <main className="relative pt-16 bg-surface min-h-screen w-full px-space-xl py-space-lg">
        <div className="flex flex-col w-full gap-space-xl">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
            <div className="lg:col-span-4 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-lg">
              <div className="flex items-start justify-between gap-space-sm">
                <div className="flex flex-col gap-space-xs">
                  <span className="font-label-sm text-label-sm uppercase text-secondary tracking-wider">
                    01 / POST /alerts/configure
                  </span>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Configure Alert Rule
                  </h2>
                </div>
                <div className="w-9 h-9 rounded-lg bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    add_alert
                  </span>
                </div>
              </div>
              {isLoadingOptions && <p>Loading geofences and vehicles...</p>}
              {optionsError && <p className="text-red-500">{optionsError}</p>}
              {!isLoadingOptions && !optionsError && (
                <form
                  id="configure-rule-form"
                  onSubmit={handleRuleSubmit}
                  className="flex flex-col gap-space-md"
                >
                  <div className="flex flex-col gap-space-xs">
                    <label
                      htmlFor="rule-geofence"
                      className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                    >
                      Geofence
                    </label>
                    <div className="relative">
                      <select
                        id="rule-geofence"
                        name="geofence_id"
                        required
                        value={selectedGeofence}
                        onChange={(e) => setSelectedGeofence(e.target.value)}
                        className="w-full appearance-none bg-surface-container-low text-on-surface font-body-md text-body-md rounded-lg px-space-md py-space-sm pr-10 focus:outline-none focus:bg-surface-container transition-colors cursor-pointer"
                      >
                        <option value="">Select Geofence</option>
                        {geofences.map((feature) => (
                          <option
                            key={feature.properties.id}
                            value={feature.properties.id}
                          >
                            {feature.properties.name}
                          </option>
                        ))}
                      </select>
                      <span className="material-symbols-outlined text-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[20px]">
                        expand_more
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-space-xs">
                    <label
                      htmlFor="rule-vehicle"
                      className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                    >
                      Vehicle (Optional)
                    </label>
                    <div className="relative">
                      <select
                        id="rule-vehicle"
                        name="vehicle_id"
                        value={selectedVehicle}
                        onChange={(e) => setSelectedVehicle(e.target.value)}
                        className="w-full appearance-none bg-surface-container-low text-on-surface font-body-md text-body-md rounded-lg px-space-md py-space-sm pr-10 focus:outline-none focus:bg-surface-container transition-colors cursor-pointer"
                      >
                        <option value="ALL">All Vehicles</option>

                        {vehicles.map((vehicle) => (
                          <option key={vehicle.id} value={vehicle.id}>
                            {vehicle.vehicle_number} - {vehicle.driver_name}
                          </option>
                        ))}
                      </select>
                      <span className="material-symbols-outlined text-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[20px]">
                        expand_more
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-space-xs">
                    <span className="font-label-sm text-label-sm uppercase text-on-surface-variant">
                      Event Type
                    </span>
                    <div
                      id="event-type-group"
                      className="grid grid-cols-3 gap-space-xs bg-surface-container-low p-space-xs rounded-lg"
                    >
                      {EVENT_OPTIONS.map((ev) => {
                        const isSelected = eventType === ev;
                        return (
                          <button
                            key={ev}
                            type="button"
                            data-event={ev}
                            onClick={() => setEventType(ev)}
                            className={`event-pill py-space-sm rounded-md font-label-md text-label-md transition-all capitalize ${
                              isSelected
                                ? "bg-primary text-on-primary shadow-sm"
                                : "text-on-surface-variant hover:text-on-surface"
                            }`}
                          >
                            {ev}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      id="rule-event-type"
                      name="event_type"
                      type="hidden"
                      value={eventType}
                    />
                  </div>

                  <div className="pt-space-sm flex items-center justify-between gap-space-md">
                    <span
                      id="rule-save-feedback"
                      className={`font-body-sm text-body-sm text-secondary transition-opacity ${
                        showSaveFeedback ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      Rule saved
                    </span>
                    <button
                      type="submit"
                      className="ml-auto inline-flex items-center gap-space-sm bg-primary hover:bg-primary-container text-on-primary font-label-md text-label-md px-space-lg py-space-sm rounded-lg shadow-sm transition-all cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        save
                      </span>
                      <span>Save Rule</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
                <div className="flex flex-col gap-space-xs">
                  <span className="font-label-sm text-label-sm uppercase text-secondary tracking-wider">
                    02 / GET /alerts
                  </span>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Configured Alert Rules
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-space-sm">
                  <div className="relative">
                    <select
                      id="filter-rules-geofence"
                      aria-label="Filter by Geofence ID"
                      value={ruleGeofenceFilter}
                      onChange={(e) => setRuleGeofenceFilter(e.target.value)}
                      className="appearance-none bg-surface-container-low text-on-surface font-body-sm text-body-sm rounded-lg px-space-md py-space-sm pr-8 focus:outline-none focus:bg-surface-container cursor-pointer"
                    >
                      <option value="">All Geofences</option>

                      {ruleGeofences.map((geofence) => (
                        <option key={geofence.id} value={geofence.id}>
                          {geofence.name}
                        </option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined text-on-surface-variant absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-[16px]">
                      filter_list
                    </span>
                  </div>

                  <div className="relative">
                    <select
                      id="filter-rules-vehicle"
                      aria-label="Filter by Vehicle ID"
                      value={ruleVehicleFilter}
                      onChange={(e) => setRuleVehicleFilter(e.target.value)}
                      className="appearance-none bg-surface-container-low text-on-surface font-body-sm text-body-sm rounded-lg px-space-md py-space-sm pr-8 focus:outline-none focus:bg-surface-container cursor-pointer"
                    >
                      <option value="">All Vehicles</option>
                      <option value="ALL">Fleet-wide Rules</option>

                      {ruleVehicles.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.name}
                        </option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined text-on-surface-variant absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-[16px]">
                      directions_car
                    </span>
                  </div>
                </div>
              </div>

              <div className="max-h-[268px] overflow-auto rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase">
                      <th className="py-space-sm px-space-md rounded-l-lg">
                        Alert ID
                      </th>
                      <th className="py-space-sm px-space-md">Geofence</th>
                      <th className="py-space-sm px-space-md">Vehicle</th>
                      <th className="py-space-sm px-space-md">Event Type</th>
                      <th className="py-space-sm px-space-md">Status</th>
                      <th className="py-space-sm px-space-md rounded-r-lg text-right">
                        Created At
                      </th>
                    </tr>
                  </thead>

                  <tbody
                    id="rules-table-body"
                    className="font-body-md text-body-md text-on-surface"
                  >
                    {isLoadingRules ? (
                      <tr>
                        <td colSpan={6} className="py-space-lg text-center">
                          Loading alert rules...
                        </td>
                      </tr>
                    ) : rulesError ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-space-lg text-center text-red-500"
                        >
                          {rulesError}
                        </td>
                      </tr>
                    ) : filteredRules.length > 0 ? (
                      filteredRules.map((r) => {
                        const statusBadge =
                          r.status === "Active"
                            ? "bg-secondary-fixed text-on-secondary-fixed-variant"
                            : "bg-surface-container-high text-on-surface-variant";
                        const eventBadge =
                          r.eventType === "both"
                            ? "bg-primary-fixed text-on-primary-fixed"
                            : "bg-surface-container text-on-surface";

                        return (
                          <tr
                            key={r.id}
                            className="hover:bg-surface-container-low/70 transition-colors"
                          >
                            <td className="py-space-sm px-space-md font-mono text-body-sm text-primary font-semibold">
                              {r.id}
                            </td>
                            <td className="py-space-sm px-space-md">
                              {r.geofence}
                            </td>
                            <td className="py-space-sm px-space-md font-mono text-body-sm">
                              {r.vehicle}
                            </td>
                            <td className="py-space-sm px-space-md">
                              <span
                                className={`inline-flex px-space-sm py-space-xs rounded-full font-label-sm text-label-sm uppercase ${eventBadge}`}
                              >
                                {r.eventType}
                              </span>
                            </td>
                            <td className="py-space-sm px-space-md">
                              <span
                                className={`inline-flex items-center gap-1.5 px-space-sm py-space-xs rounded-full font-label-sm text-label-sm ${statusBadge}`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                {r.status}
                              </span>
                            </td>
                            <td className="py-space-sm px-space-md text-right font-mono text-body-sm text-on-surface-variant">
                              {r.createdAt}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-space-lg text-center text-on-surface-variant"
                        >
                          No alert rules match the selected filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md">
              <div className="flex flex-col gap-space-xs">
                <span className="font-label-sm text-label-sm uppercase text-secondary tracking-wider">
                  03 / GET /violations/history
                </span>
                <div className="flex items-center gap-space-md flex-wrap">
                  <h2 className="font-headline-md text-headline-md text-on-surface">
                    Violation History
                  </h2>
                  <div className="inline-flex items-center gap-space-sm bg-surface-container px-space-md py-space-xs rounded-full">
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      total_count:
                    </span>
                    <span
                      id="history-total-count"
                      className="font-label-md text-label-md text-primary font-mono"
                    >
                      {filteredHistory.length}
                    </span>
                    <span className="text-outline-variant">/</span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      time_ms:
                    </span>
                    <span
                      id="history-time-ns"
                      className="font-label-md text-label-md text-secondary font-mono"
                    >
                      {formatNsToMsString(historyTimeNs)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-space-md bg-surface-container-low px-space-md py-space-sm rounded-xl">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm uppercase text-on-surface-variant">
                    24h Breach Velocity
                  </span>

                  <span
                    className={`font-title-md text-title-md ${
                      breachVelocity === null
                        ? "text-on-surface-variant"
                        : breachVelocity > 0
                          ? "text-error"
                          : breachVelocity < 0
                            ? "text-secondary"
                            : "text-primary"
                    }`}
                  >
                    {breachVelocity === null
                      ? "N/A"
                      : `${breachVelocity > 0 ? "+" : ""}${breachVelocity.toFixed(1)}%`}
                  </span>

                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    {latest24hCount} latest · {previous24hCount} previous
                  </span>
                </div>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 120 36"
                  fill="none"
                  className="w-28 h-9 text-secondary"
                >
                  <path
                    d="M2 28 L18 24 L30 26 L44 14 L58 19 L72 8 L88 15 L102 6 L118 11"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                  />
                  <circle cx="102" cy="6" r="3" fill="currentColor" />
                </svg>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-space-sm bg-surface-container-low p-space-md rounded-xl">
              <div className="flex flex-col gap-space-xs">
                <label
                  htmlFor="hist-vehicle"
                  className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                >
                  Vehicle
                </label>
                <select
                  id="hist-vehicle"
                  value={histVehicle}
                  onChange={(e) => {
                    setHistVehicle(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-surface-container-lowest text-on-surface font-body-sm text-body-sm rounded-lg px-space-sm py-space-sm focus:outline-none cursor-pointer"
                >
                  <option value="">All Vehicles</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.vehicle_number}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-space-xs">
                <label
                  htmlFor="hist-geofence"
                  className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                >
                  Geofence
                </label>
                <select
                  id="hist-geofence"
                  value={histGeofence}
                  onChange={(e) => {
                    setHistGeofence(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-surface-container-lowest text-on-surface font-body-sm text-body-sm rounded-lg px-space-sm py-space-sm focus:outline-none cursor-pointer"
                >
                  <option value="">All Geofences</option>

                  {geofences.map((feature) => (
                    <option
                      key={feature.properties.id}
                      value={String(feature.properties.id)}
                    >
                      {feature.properties.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-space-xs">
                <label
                  htmlFor="hist-start"
                  className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                >
                  Start Date
                </label>
                <input
                  id="hist-start"
                  type="date"
                  value={histStart}
                  onChange={(e) => {
                    setHistStart(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-surface-container-lowest text-on-surface font-body-sm text-body-sm rounded-lg px-space-sm py-space-sm focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-space-xs">
                <label
                  htmlFor="hist-end"
                  className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                >
                  End Date
                </label>
                <input
                  id="hist-end"
                  type="date"
                  value={histEnd}
                  onChange={(e) => {
                    setHistEnd(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-surface-container-lowest text-on-surface font-body-sm text-body-sm rounded-lg px-space-sm py-space-sm focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-space-xs">
                <label
                  htmlFor="hist-limit"
                  className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                >
                  Limit / Page
                </label>
                <select
                  id="hist-limit"
                  value={histLimit}
                  onChange={(e) => {
                    setHistLimit(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-surface-container-lowest text-on-surface font-body-sm text-body-sm rounded-lg px-space-sm py-space-sm focus:outline-none cursor-pointer"
                >
                  <option value={5}>5 per page</option>
                  <option value={10}>10 per page</option>
                  <option value={25}>25 per page</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase">
                    <th className="py-space-sm px-space-md rounded-l-lg">
                      Violation ID
                    </th>
                    <th className="py-space-sm px-space-md">Vehicle</th>
                    <th className="py-space-sm px-space-md">Geofence</th>
                    <th className="py-space-sm px-space-md">Event Type</th>
                    <th className="py-space-sm px-space-md">Coordinates</th>
                    <th className="py-space-sm px-space-md rounded-r-lg text-right">
                      Timestamp
                    </th>
                  </tr>
                </thead>
                {isLoadingHistory ? (
                  <tbody
                    id="history-table-body"
                    className="font-body-md text-body-md text-on-surface"
                  >
                    <tr>
                      <td
                        colSpan={6}
                        className="py-space-lg text-center text-on-surface-variant"
                      >
                        Loading Data...
                      </td>
                    </tr>
                  </tbody>
                ) : isHistoryError ? (
                  <tbody
                    id="history-table-body"
                    className="font-body-md text-body-md text-on-surface"
                  >
                    <tr>
                      <td
                        colSpan={6}
                        className="py-space-lg text-center text-on-surface-variant"
                      >
                        Failed To Load Data
                      </td>
                    </tr>
                  </tbody>
                ) : (
                  <tbody
                    id="history-table-body"
                    className="font-body-md text-body-md text-on-surface"
                  >
                    {pagedHistory.length > 0 ? (
                      pagedHistory.map((h) => {
                        const badgeClass =
                          h.event_type === "entry"
                            ? "bg-secondary-fixed text-on-secondary-fixed-variant"
                            : "bg-error-container text-on-error-container";

                        return (
                          <tr
                            key={h.event_id}
                            className="hover:bg-surface-container-low/70 transition-colors"
                          >
                            <td className="py-space-sm px-space-md font-mono text-body-sm text-primary font-semibold">
                              {h.event_id}
                            </td>
                            <td className="py-space-sm px-space-md font-mono text-body-sm">
                              {h.vehicle?.vehicle_number}
                            </td>
                            <td className="py-space-sm px-space-md">
                              {h.geofence?.geofence_name}
                            </td>
                            <td className="py-space-sm px-space-md">
                              <span
                                className={`inline-flex px-space-sm py-space-xs rounded-full font-label-sm text-label-sm uppercase ${badgeClass}`}
                              >
                                {h.event_type}
                              </span>
                            </td>
                            <td className="py-space-sm px-space-md font-mono text-body-sm text-on-surface-variant">
                              {`${h?.location?.latitude} - ${h?.location?.longitude}`}
                            </td>
                            <td className="py-space-sm px-space-md text-right font-mono text-body-sm text-on-surface-variant">
                              {formatDateTime(h.timestamp)}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-space-lg text-center text-on-surface-variant"
                        >
                          No violations found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                )}
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md pt-space-sm">
              <span
                id="pagination-summary"
                className="font-body-sm text-body-sm text-on-surface-variant"
              >
                {filteredHistory.length
                  ? `Showing ${startIdx + 1}–${Math.min(
                      startIdx + histLimit,
                      filteredHistory.length,
                    )} of ${filteredHistory.length} violations`
                  : "Showing 0 violations"}
              </span>

              <div className="flex items-center gap-space-sm">
                <button
                  id="prev-page"
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    chevron_left
                  </span>
                  <span>Prev</span>
                </button>

                <span
                  id="page-indicator"
                  className="font-label-md text-label-md text-primary px-space-sm"
                >
                  Page {safePage} of {totalPages}
                </span>

                <button
                  id="next-page"
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span>Next</span>
                  <span className="material-symbols-outlined text-[18px]">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
