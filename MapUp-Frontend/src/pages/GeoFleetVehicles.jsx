import { useEffect, useMemo, useState } from "react";
import { usersApi } from "../service/api";
import { formatDateTime, formatNsToMsString } from "../utils/dateAndTime";
import { dispatchTelemetryAlert } from "../components/dispatchTelemetryAlert";

const INITIAL_VEHICLES = [
  {
    id: "VH-1042",
    number: "CA-882-TRK",
    driver: "Elena Rostova",
    type: "truck",
    phone: "+1 (415) 555-0148",
    status: "Active",
    coords: "37.7749, -122.4194",
    updatedAt: "2025-05-14 14:22:08 UTC",
    geofences: [{ label: "Port Hub North", variant: "primary" }],
  },
  {
    id: "VH-1043",
    number: "NY-409-VAN",
    driver: "Devon Brooks",
    type: "van",
    phone: "+1 (212) 555-0193",
    status: "Active",
    coords: "40.7128, -74.0060",
    updatedAt: "2025-05-14 14:21:44 UTC",
    geofences: [
      { label: "Midtown Depot", variant: "primary" },
      { label: "Zone A", variant: "tertiary" },
    ],
  },
  {
    id: "VH-1044",
    number: "TX-771-CAR",
    driver: "Sora Takahashi",
    type: "car",
    phone: "+1 (512) 555-0177",
    status: "Idle",
    coords: "30.2672, -97.7431",
    updatedAt: "2025-05-14 14:15:02 UTC",
    geofences: [],
  },
  {
    id: "VH-1045",
    number: "WA-312-MOTO",
    driver: "Liam O'Connor",
    type: "motorcycle",
    phone: "+1 (206) 555-0112",
    status: "Active",
    coords: "47.6062, -122.3321",
    updatedAt: "2025-05-14 14:22:19 UTC",
    geofences: [{ label: "Downtown Express", variant: "primary" }],
  },
];

const TYPE_CONFIG = {
  truck: { label: "Truck", icon: "local_shipping" },
  car: { label: "Car", icon: "directions_car" },
  van: { label: "Van", icon: "airport_shuttle" },
  motorcycle: { label: "Motorcycle", icon: "two_wheeler" },
};

export default function GeoFleetVehicles() {
  const [vehicles, setVehicles] = useState(INITIAL_VEHICLES);
  const [totalFleetCount, setTotalFleetCount] = useState();
  const [registerLatency, setRegisterLatency] = useState("time_ns: 384,120");
  const [tableTimeNs, setTableTimeNs] = useState("time_ns: 298,440");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFeedback, setShowFeedback] = useState(false);
  const [activeVehicle, setActiveVehicle] = useState({
    trucks: 0,
    vans: 0,
    cars: 0,
    moto: 0,
    adjusted: 0,
    time_ns: 0,
  });
  // Registration form state
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [driverName, setDriverName] = useState("");
  const [vehicleType, setVehicleType] = useState("truck");
  const [driverPhone, setDriverPhone] = useState("");

  // Location modal state
  const [modalState, setModalState] = useState({
    isOpen: false,
    vehicleId: "",
    vehicleNumber: "",
    lat: "",
    lng: "",
  });

  useEffect(() => {
    if (!showFeedback) return;
    const timer = setTimeout(() => setShowFeedback(false), 3500);
    return () => clearTimeout(timer);
  }, [showFeedback]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) => {
      const typeLabel =
        TYPE_CONFIG[v.vehicle_type?.toLowerCase()]?.label || v.type;
      const geofenceLabels = v?.geofences?.map((g) => g.label).join(" ");
      const searchable = [
        v.id,
        v.vehicle_number,
        v.driver_name,
        typeLabel,
        v.phone,
        v.status,
        // v.coords,
        v.latitude,
        v.longitude,
        v.updatedAt,
        geofenceLabels,
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [searchQuery, vehicles]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    const trimmedNumber = vehicleNumber.trim();
    const trimmedDriver = driverName.trim();
    const trimmedPhone = driverPhone.trim();

    if (!trimmedNumber || !trimmedDriver || !trimmedPhone) return;

    const newVehicle = {
      vehicle_number: vehicleNumber.trim(),
      driver_name: driverName.trim(),
      vehicle_type: vehicleType,
      phone: driverPhone.trim(),
    };

    try {
      const res = await usersApi?.createVehicle(newVehicle);
      setRegisterLatency(res?.time_ns);
      const response = await usersApi.vehiclesList();
      const {
        data: { vehicles, count },
        time_ns,
      } = response;
      setVehicles(vehicles);
      setTotalFleetCount(count);
      const { trucks, vans, cars, moto, percentage } =
        getActiveVehicleStats(vehicles);
      setActiveVehicle({
        trucks,
        vans,
        cars,
        moto,
        percentage,
        time_ns,
      });
      dispatchTelemetryAlert({
        event_type: "success",
        title: "Vehicle Registered",
        message: `Vehicle ${newVehicle?.vehicle_number} was successfully registered.`,
      });
    } catch (e) {
      dispatchTelemetryAlert({
        event_type: "error",
        title: "Vehicle Registered",
        message: `Vehicle ${newVehicle?.vehicle_number} was unsuccessfully registered.`,
      });
      console.error(e);
    } finally {
      setShowFeedback(true);

      setVehicleNumber("");
      setDriverName("");
      setVehicleType("truck");
      setDriverPhone("");
    }
  };

  const openLocationModal = (id, number, coordsStr) => {
    const [lat = "", lng = ""] = coordsStr.split(",").map((s) => s.trim());
    setModalState({
      isOpen: true,
      vehicleId: id,
      vehicleNumber: number,
      lat,
      lng,
    });
  };

  const closeLocationModal = () => {
    setModalState((prev) => ({ ...prev, isOpen: false }));
  };

  const handleLocationSave = async (e) => {
    e.preventDefault();
    const formattedLat = parseFloat(modalState.lat).toFixed(4);
    const formattedLng = parseFloat(modalState.lng).toFixed(4);
    // const now = formatUtcNow();
    const payload = {
      vehicle_id: modalState.vehicleId,
      latitude: Number(formattedLat),
      longitude: Number(formattedLng),
      timestamp: new Date().toISOString(),
    };
    try {
      const res = await usersApi.updateVehicleLocation(payload);
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === modalState.vehicleId
            ? {
                ...v,
                latitude: Number(formattedLat),
                longitude: Number(formattedLng),
                updated_at: res?.data?.timestamp,
              }
            : v,
        ),
      );
      setTableTimeNs(res?.time_ns);
      dispatchTelemetryAlert({
        event_type: "success",
        title: "Update Telemetry",
        message: `Vehicle ${modalState.vehicleNumber} was successfully Updated Location.`,
      });
    } catch (e) {
      dispatchTelemetryAlert({
        event_type: "error",
        title: "Update Telemetry Failure",
        message: `Vehicle ${modalState.vehicleNumber} was unsuccess to Updated Location.`,
      });
      console.error(e);
    } finally {
      closeLocationModal();
    }
  };

  function getActiveVehicleStats(records = [], decimals = 1) {
    const counts = {
      trucks: 0,
      vans: 0,
      cars: 0,
      moto: 0,
      percentage: 0,
    };

    if (!Array.isArray(records) || records.length === 0) {
      return counts;
    }

    let activeCount = 0;

    for (const item of records) {
      if (String(item?.status).toLowerCase() !== "active") {
        continue;
      }

      activeCount += 1;
      const type = String(item?.vehicle_type).toLowerCase().trim();

      if (type === "truck" || type === "trucks") {
        counts.trucks += 1;
      } else if (type === "van" || type === "vans") {
        counts.vans += 1;
      } else if (type === "car" || type === "cars") {
        counts.cars += 1;
      } else if (type === "moto" || type === "motorcycle" || type === "bike") {
        counts.moto += 1;
      }
    }

    const rawPercentage = (activeCount / records.length) * 100;
    counts.percentage = Number(rawPercentage.toFixed(decimals));

    return counts;
  }

  // For your 3 active records out of 3 total:
  // { trucks: 1, vans: 1, cars: 1, moto: 0, percentage: 100 }

  // UseEffect

  useEffect(() => {
    let active = true;

    const loadVehicles = async () => {
      try {
        const response = await usersApi.vehiclesList();
        if (active) {
          const {
            data: { vehicles, count },
            time_ns,
          } = response;
          setTotalFleetCount(count);
          setVehicles(vehicles);
          const { trucks, vans, cars, moto, percentage } =
            getActiveVehicleStats(vehicles);
          setActiveVehicle({ trucks, vans, cars, moto, percentage, time_ns });
        }
      } catch (e) {
        if (active) {
          console.error(e);
        }
      } finally {
        console.log("finally");
      }
    };

    loadVehicles();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <main className="relative pt-16 bg-surface min-h-screen w-full px-space-xl py-space-lg">
        <div className="flex flex-col w-full gap-space-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-stretch">
            <section className="lg:col-span-8 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between gap-space-md mb-space-lg">
                <div>
                  <div className="flex items-center gap-space-sm mb-space-xs">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                      POST /vehicles
                    </span>
                    <span className="text-outline-variant">•</span>
                    <span
                      id="register-latency"
                      className="font-body-sm text-body-sm text-on-surface-variant font-mono"
                    >
                      {formatNsToMsString(registerLatency)}
                    </span>
                  </div>
                  <h2 className="font-headline-md text-headline-md text-on-surface">
                    Register New Vehicle
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined">add_road</span>
                </div>
              </div>

              <form
                id="register-vehicle-form"
                onSubmit={handleRegisterSubmit}
                className="grid grid-cols-1 md:grid-cols-2 gap-space-md"
              >
                <div className="flex flex-col gap-space-xs">
                  <label
                    htmlFor="vehicle-number"
                    className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                  >
                    Vehicle Number
                  </label>
                  <input
                    id="vehicle-number"
                    name="vehicle_number"
                    type="text"
                    required
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="e.g. KA-01-MJ-4821"
                    className="w-full bg-surface-container-low rounded-lg px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-space-xs">
                  <label
                    htmlFor="driver-name"
                    className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                  >
                    Driver Name
                  </label>
                  <input
                    id="driver-name"
                    name="driver_name"
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="e.g. Marcus Vance"
                    className="w-full bg-surface-container-low rounded-lg px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-space-xs">
                  <label
                    htmlFor="vehicle-type"
                    className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                  >
                    Vehicle Type
                  </label>
                  <div className="relative">
                    <select
                      id="vehicle-type"
                      name="vehicle_type"
                      required
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      className="w-full appearance-none bg-surface-container-low rounded-lg px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container transition-colors cursor-pointer"
                    >
                      <option value="truck">Truck</option>
                      <option value="car">Car</option>
                      <option value="van">Van</option>
                      <option value="motorcycle">Motorcycle</option>
                    </select>
                    <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[20px]">
                      expand_more
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-space-xs">
                  <label
                    htmlFor="driver-phone"
                    className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                  >
                    Phone
                  </label>
                  <input
                    id="driver-phone"
                    name="phone"
                    type="tel"
                    required
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    placeholder="e.g. +1 (415) 890-3321"
                    className="w-full bg-surface-container-low rounded-lg px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container transition-colors"
                  />
                </div>

                <div className="md:col-span-2 flex items-center justify-between pt-space-sm">
                  <p
                    id="form-feedback"
                    className={`font-body-sm text-body-sm text-secondary items-center gap-space-xs ${
                      showFeedback ? "flex" : "hidden"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      check_circle
                    </span>
                    <span>
                      Vehicle registered and telemetry stream initialized.
                    </span>
                  </p>

                  <button
                    type="submit"
                    className="ml-auto inline-flex items-center gap-space-sm bg-primary hover:bg-primary-container text-on-primary font-label-md text-label-md px-space-lg py-space-sm rounded-lg shadow-sm transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      local_shipping
                    </span>
                    <span>Register Vehicle</span>
                  </button>
                </div>
              </form>
            </section>

            <aside className="lg:col-span-4 bg-primary-container text-on-primary rounded-xl shadow-md p-space-lg flex flex-col justify-between relative overflow-hidden">
              <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-secondary/20 blur-2xl pointer-events-none" />

              <div className="flex items-start justify-between">
                <div>
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary-container">
                    Active Fleet
                  </span>
                  <div className="flex items-baseline gap-space-sm mt-space-xs">
                    <span
                      id="total-fleet-count"
                      className="font-display text-display text-on-primary"
                    >
                      {totalFleetCount}
                    </span>
                    <span className="font-body-sm text-body-sm text-primary-fixed">
                      units online
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full bg-primary text-secondary-container font-label-sm text-label-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary-container animate-pulse" />
                  <span>Live GPS</span>
                </span>
              </div>

              <div className="flex items-center gap-space-lg my-space-md">
                <div className="relative w-24 h-24 shrink-0">
                  <svg
                    className="w-full h-full -rotate-90"
                    viewBox="0 0 100 100"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="12"
                      className="text-primary"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="12"
                      strokeDasharray="110 239"
                      strokeDashoffset="0"
                      className="text-secondary-container"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="12"
                      strokeDasharray="65 239"
                      strokeDashoffset="-115"
                      className="text-primary-fixed"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="12"
                      strokeDasharray="40 239"
                      strokeDashoffset="-185"
                      className="text-on-primary-container"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-title-md text-title-md text-on-primary">
                      {`${activeVehicle?.percentage}%`}
                    </span>
                    <span className="font-body-sm text-body-sm text-primary-fixed">
                      active
                    </span>
                  </div>
                </div>

                <div className="flex-1 grid grid-cols-2 gap-x-space-md gap-y-space-xs font-body-sm text-body-sm">
                  <div className="flex items-center gap-space-xs">
                    <span className="w-2 h-2 rounded-full bg-secondary-container" />
                    <span className="text-primary-fixed">
                      {" "}
                      {`Trucks (${activeVehicle?.trucks})`}
                    </span>
                  </div>
                  <div className="flex items-center gap-space-xs">
                    <span className="w-2 h-2 rounded-full bg-primary-fixed" />
                    <span className="text-primary-fixed">{`Vans (${activeVehicle?.vans})`}</span>
                  </div>
                  <div className="flex items-center gap-space-xs">
                    <span className="w-2 h-2 rounded-full bg-on-primary-container" />
                    <span className="text-primary-fixed">{`Cars (${activeVehicle?.cars})`}</span>
                  </div>
                  <div className="flex items-center gap-space-xs">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    <span className="text-primary-fixed">{`Moto (${activeVehicle?.moto})`}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-space-sm bg-primary/40 -mx-space-lg -mb-space-lg px-space-lg py-space-sm">
                <span className="font-body-sm text-body-sm text-primary-fixed">
                  Sync Precision
                </span>
                <span className="font-body-sm text-body-sm font-mono text-secondary-container">
                  {formatNsToMsString(activeVehicle?.time_ns)}
                </span>
              </div>
            </aside>
          </div>

          <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col">
            <div className="p-space-lg flex flex-col md:flex-row md:items-center justify-between gap-space-md">
              <div>
                <div className="flex items-center gap-space-sm mb-space-xs">
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                    GET /vehicles
                  </span>
                  <span className="text-outline-variant">•</span>
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                    GET /vehicles/location/&#123;vehicle_id&#125;
                  </span>
                </div>
                <h2 className="font-headline-md text-headline-md text-on-surface">
                  Registered Vehicles
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-space-sm">
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                    search
                  </span>
                  <input
                    id="vehicle-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by ID, plate, or driver..."
                    className="bg-surface-container-low rounded-lg pl-9 pr-space-md py-space-xs font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container transition-colors w-64"
                  />
                </div>

                <div className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-lg bg-surface-container-low text-on-surface-variant font-body-sm text-body-sm font-mono">
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    speed
                  </span>
                  <span id="table-time-ns">
                    {formatNsToMsString(tableTimeNs)}
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase">
                    <th className="px-space-md py-space-sm">Vehicle ID</th>
                    <th className="px-space-md py-space-sm">Vehicle Number</th>
                    <th className="px-space-md py-space-sm">Driver Name</th>
                    <th className="px-space-md py-space-sm">Type</th>
                    <th className="px-space-md py-space-sm">Phone</th>
                    <th className="px-space-md py-space-sm">Status</th>
                    <th className="px-space-md py-space-sm">
                      Current Location
                    </th>
                    <th className="px-space-md py-space-sm text-right">
                      Quick Action
                    </th>
                  </tr>
                </thead>

                <tbody
                  id="vehicles-table-body"
                  className="font-body-md text-body-md text-on-surface"
                >
                  {filteredVehicles.map((v) => {
                    const typeInfo =
                      TYPE_CONFIG[v.vehicle_type?.toLowerCase()] ||
                      TYPE_CONFIG.car;
                    const isActive = v.status === "active";

                    return (
                      <tr
                        key={v.id}
                        data-vehicle-id={v.id}
                        className="hover:bg-surface-container-low transition-colors"
                      >
                        <td className="px-space-md py-space-md font-mono font-body-sm text-body-sm text-on-surface-variant">
                          {v.id}
                        </td>
                        <td className="px-space-md py-space-md font-title-md text-title-md text-primary">
                          {v.vehicle_number}
                        </td>
                        <td className="px-space-md py-space-md">
                          {v.driver_name}
                        </td>
                        <td className="px-space-md py-space-md">
                          <span className="inline-flex items-center gap-space-xs text-on-surface-variant">
                            <span className="material-symbols-outlined text-[18px] text-secondary">
                              {typeInfo.icon}
                            </span>
                            <span>{typeInfo.label}</span>
                          </span>
                        </td>
                        <td className="px-space-md py-space-md font-mono font-body-sm text-body-sm text-on-surface-variant">
                          {v.phone}
                        </td>
                        <td className="px-space-md py-space-md">
                          {isActive ? (
                            <span className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full bg-secondary-fixed text-on-secondary-fixed-variant font-label-sm text-label-sm">
                              <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm">
                              <span className="w-1.5 h-1.5 rounded-full bg-outline" />
                              <span>Idle</span>
                            </span>
                          )}
                        </td>
                        <td className="px-space-md py-space-md">
                          {v?.latitude && v?.longitude ? (
                            <>
                              <div className="font-mono font-body-sm text-body-sm text-on-surface location-coords">
                                {`${v?.latitude}, ${v?.longitude}`}
                              </div>
                              <div className="font-body-sm text-body-sm text-outline location-time">
                                {formatDateTime(v?.updated_at)}
                              </div>
                            </>
                          ) : (
                            <div className="font-body-sm text-body-sm text-outline location-time">
                              {"Not Updated "}
                            </div>
                          )}
                        </td>
                        <td className="px-space-md py-space-md text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openLocationModal(
                                v.id,
                                v.vehicle_number,
                                `${v.latitude} , ${v.longitude}`,
                              )
                            }
                            className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary text-primary font-label-sm text-label-sm transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              my_location
                            </span>
                            <span>Update Location</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div
            id="location-modal"
            className={`fixed inset-0 z-50 items-center justify-center bg-primary/40 backdrop-blur-sm p-space-md ${
              modalState.isOpen ? "flex" : "hidden"
            }`}
          >
            <div className="bg-surface-container-lowest rounded-xl shadow-xl w-full max-w-md p-space-lg flex flex-col gap-space-md">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                    Update Telemetry
                  </span>
                  <h3
                    id="modal-vehicle-title"
                    className="font-headline-sm text-headline-sm text-on-surface mt-space-xs"
                  >
                    Update Location — {modalState.vehicleNumber}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeLocationModal}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    close
                  </span>
                </button>
              </div>

              <form
                id="update-location-form"
                onSubmit={handleLocationSave}
                className="flex flex-col gap-space-md"
              >
                <input
                  id="modal-vehicle-id"
                  type="hidden"
                  value={modalState.vehicleId}
                />
                <div className="grid grid-cols-2 gap-space-md">
                  <div className="flex flex-col gap-space-xs">
                    <label
                      htmlFor="modal-lat"
                      className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                    >
                      Latitude
                    </label>
                    <input
                      id="modal-lat"
                      type="number"
                      step="0.0001"
                      required
                      value={modalState.lat}
                      onChange={(e) =>
                        setModalState((prev) => ({
                          ...prev,
                          lat: e.target.value,
                        }))
                      }
                      className="w-full bg-surface-container-low rounded-lg px-space-md py-space-sm font-mono font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container"
                    />
                  </div>

                  <div className="flex flex-col gap-space-xs">
                    <label
                      htmlFor="modal-lng"
                      className="font-label-sm text-label-sm uppercase text-on-surface-variant"
                    >
                      Longitude
                    </label>
                    <input
                      id="modal-lng"
                      type="number"
                      step="0.0001"
                      required
                      value={modalState.lng}
                      onChange={(e) =>
                        setModalState((prev) => ({
                          ...prev,
                          lng: e.target.value,
                        }))
                      }
                      className="w-full bg-surface-container-low rounded-lg px-space-md py-space-sm font-mono font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-space-sm pt-space-sm">
                  <button
                    type="button"
                    onClick={closeLocationModal}
                    className="px-space-md py-space-sm rounded-lg bg-surface-container-high text-on-surface font-label-md text-label-md hover:bg-surface-container-highest transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-space-lg py-space-sm rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors cursor-pointer"
                  >
                    Save Coordinates
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
