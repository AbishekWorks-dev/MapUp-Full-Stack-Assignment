import  { useMemo, useState } from "react";

const NAV_ITEMS = [
  { path: "live-map-and-alerts", label: "Live Map & Alerts", icon: "map" },
  { path: "geofences", label: "Geofences", icon: "location_on" },
  { path: "vehicles", label: "Vehicles", icon: "directions_car" },
  {
    path: "alert-rules-and-history",
    label: "Alert Rules & History",
    icon: "notifications_active",
  },
];

const VEHICLE_MARKERS = [
  {
    id: "VH-1042",
    label: "VH-1042",
    lat: "37.7812",
    lng: "-122.4110",
    icon: "local_shipping",
    btnClass: "bg-primary text-on-primary",
    posClass: "top-[160px] left-[220px]",
  },
  {
    id: "VH-2089",
    label: "VH-2089",
    lat: "37.7685",
    lng: "-122.4290",
    icon: "directions_car",
    btnClass: "bg-error text-on-error",
    posClass: "top-[210px] left-[510px]",
  },
  {
    id: "VH-3110",
    label: "VH-3110",
    lat: "37.7590",
    lng: "-122.4150",
    icon: "electric_car",
    btnClass: "bg-secondary text-on-secondary",
    posClass: "top-[370px] left-[330px]",
  },
];

const VEHICLE_OPTIONS = [
  { value: "VH-1042", label: "VH-1042 — Sprinter Van", feedName: "VH-1042 • Sprinter Van" },
  { value: "VH-2089", label: "VH-2089 — Box Truck", feedName: "VH-2089 • Box Truck" },
  { value: "VH-3110", label: "VH-3110 — Cargo EV", feedName: "VH-3110 • Cargo EV" },
  { value: "VH-4005", label: "VH-4005 — Refrigerated Unit", feedName: "VH-4005 • Refrigerated Unit" },
];

const ZONES = [
  {
    name: "Bayfront Delivery Zone",
    cat: "delivery_zone",
    badge: "bg-secondary-fixed text-on-secondary-fixed-variant",
    dot: "bg-secondary",
  },
  {
    name: "Port Restricted Zone",
    cat: "restricted_zone",
    badge: "bg-error-container text-on-error-container",
    dot: "bg-error",
  },
  {
    name: "Bridge Toll Corridor",
    cat: "toll_zone",
    badge: "bg-tertiary-fixed text-on-tertiary-fixed",
    dot: "bg-on-tertiary-fixed-variant",
  },
  {
    name: "Enterprise Customer Hub",
    cat: "customer_area",
    badge: "bg-surface-variant text-on-surface-variant",
    dot: "bg-on-surface-variant",
  },
];

const INITIAL_ALERTS = [
  {
    id: "alert-1",
    event: "ENTER",
    vehicleText: "VH-2089 • Box Truck",
    zoneName: "Port Restricted Zone",
    category: "restricted_zone",
    time: "14:31:58 UTC",
    coords: "37.7685, -122.4290",
    badge: "bg-error-container text-on-error-container",
    dot: "bg-error",
  },
  {
    id: "alert-2",
    event: "ENTER",
    vehicleText: "VH-1042 • Sprinter Van",
    zoneName: "Bayfront Delivery Zone",
    category: "delivery_zone",
    time: "14:30:12 UTC",
    coords: "37.7812, -122.4110",
    badge: "bg-secondary-fixed text-on-secondary-fixed-variant",
    dot: "bg-secondary",
  },
  {
    id: "alert-3",
    event: "EXIT",
    vehicleText: "VH-3110 • Cargo EV",
    zoneName: "Bridge Toll Corridor",
    category: "toll_zone",
    time: "14:28:45 UTC",
    coords: "37.7590, -122.4150",
    badge: "bg-tertiary-fixed text-on-tertiary-fixed",
    dot: "bg-on-tertiary-fixed-variant",
  },
];

export default function LiveMapAndAlerts() {
  const [activeNav, setActiveNav] = useState("live-map-and-alerts");
  const [selectedVehicle, setSelectedVehicle] = useState("VH-1042");
  const [lat, setLat] = useState("37.7749");
  const [lng, setLng] = useState("-122.4194");
  const [timestamp, setTimestamp] = useState("2025-05-12T14:32:10Z");
  const [coordPill, setCoordPill] = useState("37.7749, -122.4194");
  const [clickPin, setClickPin] = useState(null);
  const [latency, setLatency] = useState("142,800");
  const [currentZone, setCurrentZone] = useState(ZONES[0]);
  const [alertFilter, setAlertFilter] = useState("ALL");
  const [alerts, setAlerts] = useState(INITIAL_ALERTS);

  const visibleAlerts = useMemo(() => {
    if (alertFilter === "ALL") return alerts;
    return alerts.filter((item) => item.event === alertFilter);
  }, [alertFilter, alerts]);

  const handleMapClick = (e) => {
    if (e.target.closest(".vehicle-marker") || e.target.closest("#btn-recenter")) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const normX = x / rect.width;
    const normY = y / rect.height;

    const nextLat = (37.8 - normY * 0.055).toFixed(4);
    const nextLng = (-122.45 + normX * 0.065).toFixed(4);

    setLat(nextLat);
    setLng(nextLng);
    setCoordPill(`${nextLat}, ${nextLng}`);
    setClickPin({ x, y });
  };

  const handleMarkerClick = (marker) => {
    setSelectedVehicle(marker.id);
    setLat(marker.lat);
    setLng(marker.lng);
    setCoordPill(`${marker.lat}, ${marker.lng}`);
  };

  const handleUseNow = () => {
    setTimestamp(`${new Date().toISOString().split(".")[0]}Z`);
  };

  const handleLocationSubmit = (e) => {
    e.preventDefault();
    const ns = Math.floor(95000 + Math.random() * 90000);
    const formattedNs = ns.toLocaleString();
    setLatency(formattedNs);

    const chosen = ZONES[Math.floor(Math.random() * ZONES.length)];
    setCurrentZone(chosen);

    const vehicleObj =
      VEHICLE_OPTIONS.find((v) => v.value === selectedVehicle) || VEHICLE_OPTIONS[0];
    const nowTime = `${new Date().toISOString().slice(11, 19)} UTC`;

    const newAlert = {
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      event: "ENTER",
      vehicleText: vehicleObj.feedName,
      zoneName: chosen.name,
      category: chosen.cat,
      time: nowTime,
      coords: `${lat}, ${lng}`,
      badge: chosen.badge,
      dot: chosen.dot,
    };

    setAlerts((prev) => [newAlert, ...prev]);
  };

  return (
    <div className="bg-surface font-body-md text-body-md text-on-surface min-h-screen">
      <aside className="fixed left-0 top-0 h-full w-64 bg-primary-container z-50 flex flex-col pt-space-lg pb-space-xl">
        <div className="px-space-lg mb-space-xl flex items-center gap-space-sm">
          <span className="material-symbols-outlined text-secondary-container">
            radar
          </span>
          <span className="font-headline-sm text-headline-sm text-on-primary tracking-tight">
            GeoFleet
          </span>
        </div>
        <nav
          className="flex-1 px-space-md space-y-space-xs"
          data-active-classes="bg-secondary text-on-secondary font-semibold"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.path;
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                data-path={item.path}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveNav(item.path);
                }}
                className={`flex items-center px-space-md py-space-sm rounded-lg transition-colors font-label-md text-label-md ${
                  isActive
                    ? "bg-secondary text-on-secondary font-semibold"
                    : "text-primary-fixed hover:bg-primary hover:text-on-primary"
                }`}
              >
                <span className="material-symbols-outlined mr-space-md">
                  {item.icon}
                </span>
                {item.label}
              </a>
            );
          })}
        </nav>
      </aside>

      <div >
        <header className="fixed top-0 left-64 right-0 h-16 bg-surface/80 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-40 flex items-center justify-between px-space-xl">
          <div className="font-title-md text-title-md text-on-surface">
            Geofencing &amp; Vehicle Tracking
          </div>
          <div className="flex items-center gap-space-md">
            <div className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full bg-secondary-fixed text-on-secondary-fixed-variant font-label-sm text-label-sm">
              <span className="w-2 h-2 rounded-full bg-secondary" />
              <span>ws/alerts</span>
            </div>
            <button
              type="button"
              aria-label="Notifications"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
            >
              <span className="material-symbols-outlined">notifications</span>
            </button>
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-on-primary text-[18px]">
                person
              </span>
            </div>
          </div>
        </header>

        <main className="relative pt-16 bg-surface min-h-screen w-full px-space-xl py-space-lg">
          <div className="flex flex-col w-full gap-space-lg">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-md">
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex items-center justify-between">
                <div className="min-w-0">
                  <div className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Active Vehicles
                  </div>
                  <div className="flex items-baseline gap-space-sm mt-space-xs">
                    <span className="font-headline-lg text-headline-lg text-primary">
                      24
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant font-label-sm text-label-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                      Live
                    </span>
                  </div>
                </div>
                <svg className="w-16 h-10 text-secondary shrink-0" fill="none" viewBox="0 0 64 40">
                  <path
                    d="M2 32 L14 26 L26 28 L38 14 L50 18 L62 6"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                  />
                  <circle cx="62" cy="6" fill="currentColor" r="3" />
                </svg>
              </div>

              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex items-center justify-between">
                <div className="min-w-0">
                  <div className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Active Geofences
                  </div>
                  <div className="flex items-baseline gap-space-sm mt-space-xs">
                    <span className="font-headline-lg text-headline-lg text-primary">
                      12
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant truncate">
                      4 categories
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-lg bg-primary-fixed flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined">pentagon</span>
                </div>
              </div>

              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex items-center justify-between">
                <div className="min-w-0">
                  <div className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Stream Status
                  </div>
                  <div className="flex items-baseline gap-space-sm mt-space-xs">
                    <span className="font-headline-md text-headline-md text-primary">
                      ws/alerts
                    </span>
                    <span className="font-label-sm text-label-sm text-secondary">
                      Connected
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-lg bg-secondary-fixed flex items-center justify-center text-secondary shrink-0">
                  <span className="material-symbols-outlined">sensors</span>
                </div>
              </div>

              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex items-center justify-between">
                <div className="min-w-0">
                  <div className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Eval Latency
                  </div>
                  <div className="flex items-baseline gap-space-sm mt-space-xs">
                    <span
                      id="kpi-latency"
                      className="font-headline-lg text-headline-lg text-primary"
                    >
                      {latency}
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      ns
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant shrink-0">
                  <span className="material-symbols-outlined">speed</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg items-start">
              <div className="xl:col-span-8 flex flex-col gap-space-md">
                <div className="bg-surface-container-lowest rounded-xl shadow-md overflow-hidden relative">
                  <div className="flex items-center justify-between px-space-lg py-space-md bg-surface-container-low">
                    <div className="flex items-center gap-space-sm">
                      <span className="material-symbols-outlined text-secondary">
                        map
                      </span>
                      <h2 className="font-title-md text-title-md text-on-surface">
                        Live Spatial Telemetry
                      </h2>
                      <span className="font-body-sm text-body-sm text-on-surface-variant hidden sm:inline">
                        • Click anywhere on map to set coordinates
                      </span>
                    </div>
                    <div className="flex items-center gap-space-xs">
                      <span
                        id="map-coord-pill"
                        className="px-space-sm py-space-xs rounded-lg bg-surface-container-lowest font-body-sm text-body-sm text-on-surface shadow-sm"
                      >
                        {coordPill}
                      </span>
                    </div>
                  </div>

                  <div
                    id="interactive-map"
                    data-location="San Francisco, CA"
                    onClick={handleMapClick}
                    style={{
                      backgroundImage:
                        "url('https://lh3.googleusercontent.com/aida-public/AB6AXuD-g7RHO2yciH0dljB9N6j05Hm4jw3g1ADvcGgTzcb-8mZZy6Bu_JQ2OEi3knIOxLY3lDuazkZp5MXdGWy7zs9Y6KqadJUKx_LCg8pdOeR3pD1VCywudej1kzZxzXaSdWIA86ev4wSdD6LQk9iLCoQe5d74xO1hRXArXIBrzTw3XBN9CsgjpQKM1iqkQDVXOttd3W9xi6tHtYyTWPoU0Sy8G8ON7iWIgfFgwJYMcHg')",
                    }}
                    className="relative w-full h-[560px] bg-cover bg-center cursor-crosshair select-none overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-primary/5 pointer-events-none" />
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      preserveAspectRatio="none"
                      viewBox="0 0 800 560"
                    >
                      <polygon
                        className="fill-secondary/25 stroke-secondary"
                        points="110,90 290,70 330,210 150,240"
                        strokeLinejoin="round"
                        strokeWidth="2.5"
                      />
                      <polygon
                        className="fill-error/25 stroke-error"
                        points="440,110 610,130 580,270 410,240"
                        strokeLinejoin="round"
                        strokeWidth="2.5"
                      />
                      <polygon
                        className="fill-tertiary-fixed/50 stroke-on-tertiary-fixed-variant"
                        points="220,310 390,290 420,430 240,450"
                        strokeDasharray="6 4"
                        strokeLinejoin="round"
                        strokeWidth="2.5"
                      />
                      <polygon
                        className="fill-surface-variant/60 stroke-on-surface-variant"
                        points="520,330 700,310 720,460 540,480"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>

                    <div className="absolute top-[115px] left-[165px] pointer-events-none">
                      <span className="px-2 py-0.5 rounded bg-secondary text-on-secondary font-label-sm text-label-sm shadow-sm">
                        Bayfront Delivery Zone
                      </span>
                    </div>
                    <div className="absolute top-[150px] left-[455px] pointer-events-none">
                      <span className="px-2 py-0.5 rounded bg-error text-on-error font-label-sm text-label-sm shadow-sm">
                        Port Restricted Zone
                      </span>
                    </div>
                    <div className="absolute top-[350px] left-[255px] pointer-events-none">
                      <span className="px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-label-sm shadow-sm">
                        Bridge Toll Corridor
                      </span>
                    </div>
                    <div className="absolute top-[380px] left-[565px] pointer-events-none">
                      <span className="px-2 py-0.5 rounded bg-inverse-surface text-inverse-on-surface font-label-sm text-label-sm shadow-sm">
                        Enterprise Customer Hub
                      </span>
                    </div>

                    {VEHICLE_MARKERS.map((marker) => (
                      <button
                        key={marker.id}
                        type="button"
                        data-vehicle={marker.id}
                        data-lat={marker.lat}
                        data-lng={marker.lng}
                        onClick={() => handleMarkerClick(marker)}
                        className={`vehicle-marker absolute ${marker.posClass} -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center`}
                      >
                        <div
                          className={`w-9 h-9 rounded-full ${marker.btnClass} shadow-md flex items-center justify-center group-hover:scale-110 transition-transform`}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {marker.icon}
                          </span>
                        </div>
                        <span className="mt-1 px-1.5 py-0.5 rounded bg-surface/95 text-on-surface font-label-sm text-label-sm shadow-sm">
                          {marker.label}
                        </span>
                      </button>
                    ))}

                    {clickPin && (
                      <div
                        id="click-pin"
                        style={{ left: `${clickPin.x}px`, top: `${clickPin.y}px` }}
                        className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                      >
                        <div className="flex flex-col items-center">
                          <span
                            className="material-symbols-outlined text-primary text-[32px]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            location_on
                          </span>
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 -mt-1 animate-ping" />
                        </div>
                      </div>
                    )}

                    <div className="absolute bottom-space-md left-space-md bg-surface/90 backdrop-blur-md rounded-xl p-space-md shadow-md flex flex-wrap items-center gap-space-md">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-secondary" />
                        <span className="font-label-sm text-label-sm text-on-surface">
                          delivery_zone
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-error" />
                        <span className="font-label-sm text-label-sm text-on-surface">
                          restricted_zone
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-on-tertiary-fixed-variant" />
                        <span className="font-label-sm text-label-sm text-on-surface">
                          toll_zone
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-on-surface-variant" />
                        <span className="font-label-sm text-label-sm text-on-surface">
                          customer_area
                        </span>
                      </div>
                    </div>

                    <div className="absolute top-space-md right-space-md flex flex-col gap-space-xs">
                      <button
                        id="btn-recenter"
                        type="button"
                        aria-label="Recenter map"
                        className="w-9 h-9 rounded-lg bg-surface/90 backdrop-blur-md text-on-surface shadow-sm flex items-center justify-center hover:bg-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          my_location
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="xl:col-span-4 flex flex-col gap-space-lg">
                <section className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col gap-space-md">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                        POST /vehicles/location
                      </span>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface mt-0.5">
                        Update Vehicle Location
                      </h3>
                    </div>
                    <div className="w-9 h-9 rounded-lg bg-primary-fixed flex items-center justify-center text-primary">
                      <span className="material-symbols-outlined text-[20px]">
                        edit_location_alt
                      </span>
                    </div>
                  </div>

                  <form
                    id="location-form"
                    onSubmit={handleLocationSubmit}
                    className="flex flex-col gap-space-sm"
                  >
                    <div>
                      <label
                        htmlFor="vehicle-select"
                        className="block font-label-sm text-label-sm text-on-surface-variant mb-1"
                      >
                        Vehicle
                      </label>
                      <select
                        id="vehicle-select"
                        value={selectedVehicle}
                        onChange={(e) => setSelectedVehicle(e.target.value)}
                        className="w-full rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container"
                      >
                        {VEHICLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-space-sm">
                      <div>
                        <label
                          htmlFor="input-lat"
                          className="block font-label-sm text-label-sm text-on-surface-variant mb-1"
                        >
                          Latitude
                        </label>
                        <input
                          id="input-lat"
                          type="number"
                          step="0.0001"
                          value={lat}
                          onChange={(e) => setLat(e.target.value)}
                          className="w-full rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="input-lng"
                          className="block font-label-sm text-label-sm text-on-surface-variant mb-1"
                        >
                          Longitude
                        </label>
                        <input
                          id="input-lng"
                          type="number"
                          step="0.0001"
                          value={lng}
                          onChange={(e) => setLng(e.target.value)}
                          className="w-full rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="input-ts"
                          className="font-label-sm text-label-sm text-on-surface-variant"
                        >
                          Timestamp (ISO 8601)
                        </label>
                        <button
                          id="btn-now"
                          type="button"
                          onClick={handleUseNow}
                          className="font-label-sm text-label-sm text-secondary hover:underline"
                        >
                          Use Now
                        </button>
                      </div>
                      <input
                        id="input-ts"
                        type="text"
                        value={timestamp}
                        onChange={(e) => setTimestamp(e.target.value)}
                        className="w-full rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-body-sm text-on-surface focus:outline-none focus:bg-surface-container"
                      />
                    </div>

                    <button
                      type="submit"
                      className="mt-space-xs w-full rounded-lg bg-primary text-on-primary py-space-sm px-space-md font-label-md text-label-md hover:bg-primary-container transition-colors flex items-center justify-center gap-space-xs shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        send
                      </span>
                      <span>Update Location</span>
                    </button>
                  </form>

                  <div
                    id="location-result"
                    className="rounded-lg bg-surface-container-low p-space-md flex flex-col gap-space-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-label-sm text-label-sm text-on-surface-variant">
                        Current Geofences
                      </span>
                      <span
                        id="result-time-ns"
                        className="font-label-sm text-label-sm text-secondary"
                      >
                        time_ns: {latency} ns
                      </span>
                    </div>
                    <div
                      id="result-geofences"
                      className="flex flex-wrap gap-space-xs mt-1"
                    >
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full ${currentZone.badge} font-label-sm text-label-sm`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${currentZone.dot}`}
                        />
                        {currentZone.name}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col gap-space-md">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                        <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                          ws/alerts
                        </span>
                      </div>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface mt-0.5">
                        Real-time Alert Feed
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 bg-surface-container-low rounded-lg p-1">
                      {[
                        { key: "ALL", label: "All" },
                        { key: "ENTER", label: "Enter" },
                        { key: "EXIT", label: "Exit" },
                      ].map((tab) => {
                        const active = alertFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            data-filter={tab.key}
                            onClick={() => setAlertFilter(tab.key)}
                            className={`alert-filter px-2 py-1 rounded font-label-sm text-label-sm ${
                              active
                                ? "bg-surface-container-lowest text-on-surface shadow-sm"
                                : "text-on-surface-variant hover:text-on-surface"
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    id="alert-feed"
                    className="flex flex-col gap-space-sm max-h-[320px] overflow-y-auto pr-1"
                  >
                    {visibleAlerts.map((item) => (
                      <div
                        key={item.id}
                        data-event={item.event}
                        className="alert-item rounded-lg bg-surface-container-low p-space-md flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title-md text-title-md text-on-surface truncate">
                            {item.vehicleText}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full ${item.badge} font-label-sm text-label-sm shrink-0`}
                          >
                            {item.event}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-on-surface-variant font-body-sm text-body-sm">
                          <span
                            className={`w-2 h-2 rounded-full ${item.dot} shrink-0`}
                          />
                          <span className="truncate">
                            {item.zoneName} ({item.category})
                          </span>
                        </div>
                        <div className="flex items-center justify-between font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                          <span>{item.time}</span>
                          <span>{item.coords}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}