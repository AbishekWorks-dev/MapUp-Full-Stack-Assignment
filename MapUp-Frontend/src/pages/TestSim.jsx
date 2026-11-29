import  { useCallback, useEffect, useState } from "react";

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

const STEP_OPTIONS = [10, 50, 100, 500];

const INITIAL_HISTORY = [
  { x: 260, y: 280 },
  { x: 290, y: 265 },
  { x: 315, y: 250 },
  { x: 345, y: 230 },
  { x: 375, y: 225 },
];

const INITIAL_ALERTS = [
  {
    id: "init-breach",
    type: "CRITICAL_BREACH",
    time: "14:31:15 UTC",
    message:
      "Vehicle KA-01-AB-1234 breached GF-102 (Port Restricted Zone). Dispatch automated SMS alert queued.",
    highlightVehicle: "KA-01-AB-1234",
  },
  {
    id: "init-entry",
    type: "ZONE_ENTRY",
    time: "14:32:01 UTC",
    message:
      "Entered GF-101 (Downtown Delivery Zone). Telemetry sync confirmed at 1.42ms.",
    highlightGeofence: "GF-101 (Downtown Delivery Zone)",
  },
];

function checkGeofences(x, y) {
  const inRestricted = x >= 540 && x <= 760 && y >= 240 && y <= 470;
  const inDowntown = x >= 140 && x <= 510 && y >= 110 && y <= 390;
  const inToll = x >= 630 && x <= 940 && y >= 40 && y <= 170;
  return { inRestricted, inDowntown, inToll };
}

function mapToCoords(x, y) {
  const lat = 37.795 - (y / 680) * 0.035;
  const lng = -122.435 + (x / 1000) * 0.045;
  return {
    lat: parseFloat(lat.toFixed(5)),
    lng: parseFloat(lng.toFixed(5)),
  };
}

function coordsToMap(lat, lng) {
  const y = ((37.795 - lat) / 0.035) * 680;
  const x = ((lng - -122.435) / 0.045) * 1000;
  return {
    x: Math.max(20, Math.min(980, x)),
    y: Math.max(20, Math.min(660, y)),
  };
}

function formatUtcTime() {
  return `${new Date().toISOString().substring(11, 19)} UTC`;
}

export default function TestSim() {
  const [activeNav, setActiveNav] = useState("live-map-and-alerts");

  // Simulation state
  const [vehicleId, setVehicleId] = useState("veh_456");
  const [lat, setLat] = useState(37.7849);
  const [lng, setLng] = useState(-122.4194);
  const [heading, setHeading] = useState(45);
  const [headingLabel, setHeadingLabel] = useState("45° NE");
  const [speed, setSpeed] = useState(48);
  const [stepSizeMeters, setStepSizeMeters] = useState(50);
  const [mapX, setMapX] = useState(375);
  const [mapY, setMapY] = useState(225);
  const [history, setHistory] = useState(INITIAL_HISTORY);
  const [autoDrive, setAutoDrive] = useState(false);
  const [isCenteredPulse, setIsCenteredPulse] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // Telemetry & response state
  const [executionTimeNs, setExecutionTimeNs] = useState(1842900);
  const [alertsLog, setAlertsLog] = useState(INITIAL_ALERTS);

  const pushAlert = useCallback((type, message) => {
    const newItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      time: formatUtcTime(),
      message,
    };
    setAlertsLog((prev) => [newItem, ...prev].slice(0, 5));
  }, []);

  const applyPosition = useCallback(
    (nextX, nextY, nextLat, nextLng, nextHeading, options = {}) => {
      const {
        emitEvent = true,
        eventType = "PING_ACK",
        eventMessage = "",
        updateHeadingLabelText = null,
      } = options;

      const clampedX = Math.max(20, Math.min(980, nextX));
      const clampedY = Math.max(20, Math.min(660, nextY));
      const roundedHeading = Math.round(nextHeading);

      setMapX(clampedX);
      setMapY(clampedY);
      setLat(nextLat);
      setLng(nextLng);
      setHeading(roundedHeading);

      if (updateHeadingLabelText !== null) {
        setHeadingLabel(updateHeadingLabelText);
      } else {
        setHeadingLabel(`${roundedHeading}°`);
      }

      setHistory((prev) => {
        const updated = [...prev, { x: clampedX, y: clampedY }];
        return updated.length > 8 ? updated.slice(-8) : updated;
      });

      const nextExecNs = Math.floor(1300000 + Math.random() * 600000);
      setExecutionTimeNs(nextExecNs);

      const { inRestricted } = checkGeofences(clampedX, clampedY);
      if (inRestricted && emitEvent) {
        pushAlert(
          "CRITICAL_BREACH",
          "GF-102 Port Restricted Zone breached! Immediate dispatch broadcasted."
        );
      } else if (emitEvent && eventMessage) {
        pushAlert(eventType, eventMessage);
      }
    },
    [pushAlert]
  );

  // Auto-Drive interval loop
  useEffect(() => {
    if (!autoDrive) return;

    const timer = setInterval(() => {
      const rad = (heading * Math.PI) / 180;
      let nextX = mapX + Math.sin(rad) * 12;
      let nextY = mapY - Math.cos(rad) * 12;
      let nextHeading = heading;

      if (nextX < 50 || nextX > 950) {
        nextHeading = (nextHeading + 140) % 360;
        nextX = Math.max(50, Math.min(950, nextX));
      }
      if (nextY < 50 || nextY > 630) {
        nextHeading = (nextHeading + 140) % 360;
        nextY = Math.max(50, Math.min(630, nextY));
      }

      const coords = mapToCoords(nextX, nextY);
      applyPosition(nextX, nextY, coords.lat, coords.lng, nextHeading, {
        emitEvent: true,
        eventType: "AUTO_DRIVE_PING",
        eventMessage: `Auto-drive telemetry ping at [${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}].`,
        updateHeadingLabelText: `${Math.round(nextHeading)}°`,
      });
    }, 1100);

    return () => clearInterval(timer);
  }, [autoDrive, heading, mapX, mapY, applyPosition]);

  const stepDirection = useCallback(
    (dx, dy, newHeading) => {
      const stepPixel = (stepSizeMeters / 10) * 4;
      const nextX = Math.max(30, Math.min(950, mapX + dx * stepPixel));
      const nextY = Math.max(30, Math.min(640, mapY + dy * stepPixel));
      const coords = mapToCoords(nextX, nextY);

      applyPosition(nextX, nextY, coords.lat, coords.lng, newHeading, {
        emitEvent: true,
        eventType: "STEP_PING",
        eventMessage: `Stepped ${stepSizeMeters}m to [${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}].`,
        updateHeadingLabelText: `${newHeading}°`,
      });
    },
    [stepSizeMeters, mapX, mapY, applyPosition]
  );

  // Keyboard WASD / Arrows
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag && ["input", "select", "textarea"].includes(tag)) return;

      if (e.key === "ArrowUp" || e.key.toLowerCase() === "w") {
        e.preventDefault();
        stepDirection(0, -1, 0);
      } else if (e.key === "ArrowDown" || e.key.toLowerCase() === "s") {
        e.preventDefault();
        stepDirection(0, 1, 180);
      } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
        e.preventDefault();
        stepDirection(-1, 0, 270);
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
        e.preventDefault();
        stepDirection(1, 0, 90);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [stepDirection]);

  const handleMapSvgClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = 1000 / rect.width;
    const scaleY = 680 / rect.height;
    const clickX = Math.round((e.clientX - rect.left) * scaleX);
    const clickY = Math.round((e.clientY - rect.top) * scaleY);
    const coords = mapToCoords(clickX, clickY);

    applyPosition(clickX, clickY, coords.lat, coords.lng, heading, {
      emitEvent: true,
      eventType: "RELOCATE_PING",
      eventMessage: `Manual click relocation to [${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}] dispatched.`,
    });
  };

  const handleLatInputChange = (e) => {
    const parsed = parseFloat(e.target.value);
    if (Number.isNaN(parsed)) return;
    const pos = coordsToMap(parsed, lng);
    setLat(parsed);
    setMapX(pos.x);
    setMapY(pos.y);
  };

  const handleLngInputChange = (e) => {
    const parsed = parseFloat(e.target.value);
    if (Number.isNaN(parsed)) return;
    const pos = coordsToMap(lat, parsed);
    setLng(parsed);
    setMapX(pos.x);
    setMapY(pos.y);
  };

  const handleNudge = (deltaLat, deltaLng) => {
    const nextLat = Number((lat + deltaLat).toFixed(5));
    const nextLng = Number((lng + deltaLng).toFixed(5));
    const pos = coordsToMap(nextLat, nextLng);

    applyPosition(pos.x, pos.y, nextLat, nextLng, heading, {
      emitEvent: true,
      eventType: "NUDGE_PING",
      eventMessage: `Coordinate nudge to [${nextLat.toFixed(4)}, ${nextLng.toFixed(4)}] dispatched.`,
    });
  };

  const handleDispatchPing = () => {
    applyPosition(mapX, mapY, lat, lng, heading, {
      emitEvent: true,
      eventType: "PING_ACK",
      eventMessage: "POST /vehicles/location response code 200 recorded in 1.42ms.",
    });
  };

  const handleResetToHub = () => {
    const hubX = 260;
    const hubY = 240;
    const coords = mapToCoords(hubX, hubY);
    applyPosition(hubX, hubY, coords.lat, coords.lng, 45, {
      emitEvent: true,
      eventType: "HUB_RESET",
      eventMessage: "Vehicle reset to Downtown Distribution Hub (GF-101 base).",
      updateHeadingLabelText: "45°",
    });
  };

  const handleLoadPreset = () => {
    const presetX = 640;
    const presetY = 320;
    const coords = mapToCoords(presetX, presetY);
    applyPosition(presetX, presetY, coords.lat, coords.lng, 95, {
      emitEvent: true,
      eventType: "PRESET_LOADED",
      eventMessage: 'Preset trajectory "Cross Restricted Zone" engaged directly at GF-102.',
      updateHeadingLabelText: "95°",
    });
  };

  const handleCenterVehicle = () => {
    setIsCenteredPulse(true);
    setTimeout(() => setIsCenteredPulse(false), 400);
  };

  const { inRestricted, inDowntown, inToll } = checkGeofences(mapX, mapY);
  const activeGeofences = inRestricted
    ? ["GF-102"]
    : inDowntown
    ? ["GF-101"]
    : inToll
    ? ["GF-103"]
    : [];

  const payloadJson = JSON.stringify(
    {
      vehicle_id: vehicleId,
      location_updated: true,
      coords: [lat, lng],
      heading_deg: heading,
      speed_kph: Number(speed).toFixed(1),
      current_geofences: activeGeofences,
      breached_restricted: inRestricted,
      execution_time_ns: executionTimeNs,
    },
    null,
    2
  ).replace(/"speed_kph": "([\d.]+)"/, '"speed_kph": $1');

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(payloadJson);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1500);
  };

  const trailPointsStr = history.map((p) => `${p.x},${p.y}`).join(" ");
  const latencyMs = (executionTimeNs / 1000000).toFixed(2);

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

      <div className="pl-64">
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
            {/* Top Header & Telemetry Strip */}
            <div className="flex flex-col gap-space-sm">
              <div className="flex flex-wrap items-center justify-between gap-space-md">
                <div>
                  <div className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm mb-1">
                    <span className="tracking-wider uppercase">
                      Simulation Suite
                    </span>
                    <span className="material-symbols-outlined text-[14px]">
                      chevron_right
                    </span>
                    <span className="text-secondary font-semibold">
                      Manual Movement Controller
                    </span>
                  </div>
                  <h1 className="font-headline-md text-headline-md text-primary tracking-tight">
                    Manual Vehicle Movement Simulator
                  </h1>
                </div>

                <div className="flex items-center gap-space-xs">
                  <button
                    id="btn-reset"
                    type="button"
                    onClick={handleResetToHub}
                    className="flex items-center gap-space-xs px-space-md py-2 rounded-lg bg-surface-container-high text-primary hover:bg-surface-container-highest transition-colors font-label-md text-label-md shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      replay
                    </span>
                    <span>Reset to Hub</span>
                  </button>

                  <button
                    id="btn-preset"
                    type="button"
                    onClick={handleLoadPreset}
                    className="flex items-center gap-space-xs px-space-md py-2 rounded-lg bg-surface-container-high text-primary hover:bg-surface-container-highest transition-colors font-label-md text-label-md shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px] text-error">
                      alt_route
                    </span>
                    <span>Load Preset Path</span>
                  </button>

                  <button
                    id="btn-autodrive"
                    type="button"
                    onClick={() => setAutoDrive((prev) => !prev)}
                    className={`flex items-center gap-space-xs px-space-md py-2 rounded-lg text-on-secondary transition-colors font-label-md text-label-md shadow-sm ${
                      autoDrive
                        ? "bg-error"
                        : "bg-secondary hover:bg-secondary-container hover:text-on-secondary-container"
                    }`}
                  >
                    <span
                      id="autodrive-icon"
                      className="material-symbols-outlined text-[18px]"
                    >
                      {autoDrive ? "pause" : "play_arrow"}
                    </span>
                    <span id="autodrive-label">
                      {autoDrive ? "Stop Auto-Drive" : "Auto-Drive Mode"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-space-sm">
                <div className="flex items-center justify-between px-space-md py-2.5 rounded-lg bg-surface-container-lowest shadow-sm">
                  <div className="flex items-center gap-space-xs">
                    <span className="w-2 h-2 rounded-full bg-secondary" />
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      API Target
                    </span>
                  </div>
                  <span className="font-label-sm text-label-sm text-primary font-mono font-medium">
                    POST /vehicles/location
                  </span>
                </div>

                <div className="flex items-center justify-between px-space-md py-2.5 rounded-lg bg-surface-container-lowest shadow-sm">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-[16px] text-secondary">
                      speed
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Engine Latency
                    </span>
                  </div>
                  <div className="flex items-center gap-space-xs">
                    <span
                      id="stat-latency"
                      className="font-label-sm text-label-sm text-primary font-mono font-bold"
                    >
                      {latencyMs} ms
                    </span>
                    <span className="text-[10px] text-on-surface-variant font-mono">
                      ({executionTimeNs.toLocaleString()} ns)
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between px-space-md py-2.5 rounded-lg bg-surface-container-lowest shadow-sm">
                  <div className="flex items-center gap-space-xs">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary" />
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      WebSocket Status
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-label-sm text-label-sm text-secondary font-mono font-semibold">
                    ws://cluster-01/ws/alerts
                  </span>
                </div>
              </div>
            </div>

            {/* Two-Column Simulator Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg items-start">
              {/* LEFT COLUMN - Interactive Spatial Simulation Canvas */}
              <div className="xl:col-span-8 flex flex-col gap-space-md">
                <div
                  id="map-canvas-container"
                  className="relative w-full h-[680px] bg-[#0c192c] rounded-xl overflow-hidden shadow-lg select-none"
                >
                  <svg
                    id="gis-map"
                    viewBox="0 0 1000 680"
                    onClick={handleMapSvgClick}
                    className="w-full h-full cursor-crosshair"
                  >
                    <defs>
                      <pattern
                        id="street-grid"
                        width="40"
                        height="40"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M 40 0 L 0 0 0 40"
                          fill="none"
                          stroke="#162c4a"
                          strokeWidth="0.8"
                        />
                      </pattern>
                      <filter
                        id="glow-cyan"
                        width="140%"
                        height="140%"
                        x="-20%"
                        y="-20%"
                      >
                        <feGaussianBlur
                          stdDeviation="4"
                          result="blur"
                        />
                        <feComposite
                          in="SourceGraphic"
                          in2="blur"
                          operator="over"
                        />
                      </filter>
                      <filter
                        id="glow-danger"
                        width="140%"
                        height="140%"
                        x="-20%"
                        y="-20%"
                      >
                        <feGaussianBlur
                          stdDeviation="5"
                          result="blur"
                        />
                        <feComposite
                          in="SourceGraphic"
                          in2="blur"
                          operator="over"
                        />
                      </filter>
                    </defs>

                    <rect width="1000" height="680" fill="#071426" />
                    <rect
                      width="1000"
                      height="680"
                      fill="url(#street-grid)"
                      opacity="0.6"
                    />

                    <path
                      d="M 680 0 Q 720 180 640 320 T 780 680 L 1000 680 L 1000 0 Z"
                      fill="#050e1b"
                      opacity="0.85"
                    />
                    <path
                      d="M 680 0 Q 720 180 640 320 T 780 680"
                      fill="none"
                      stroke="#18365d"
                      strokeWidth="2"
                      strokeDasharray="6,4"
                    />
                    <text
                      x="820"
                      y="240"
                      fill="#2d4f7c"
                      className="font-mono text-[13px] font-medium tracking-widest uppercase"
                    >
                      San Francisco Bay
                    </text>

                    <g
                      fill="none"
                      stroke="#1b395f"
                      strokeWidth="2.5"
                      opacity="0.7"
                    >
                      <line x1="0" y1="180" x2="670" y2="180" />
                      <line x1="0" y1="360" x2="640" y2="360" />
                      <line x1="0" y1="520" x2="710" y2="520" />
                      <line x1="220" y1="0" x2="220" y2="680" />
                      <line x1="480" y1="0" x2="480" y2="680" />
                      <line
                        x1="60"
                        y1="620"
                        x2="660"
                        y2="120"
                        stroke="#254d7f"
                        strokeWidth="3"
                      />
                    </g>

                    <g id="geofence-downtown">
                      <polygon
                        points="140,140 440,110 510,340 190,390"
                        fill="#006496"
                        fillOpacity="0.22"
                        stroke="#75c3ff"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                      <text
                        x="160"
                        y="165"
                        fill="#cce5ff"
                        className="font-mono text-[11px] font-semibold tracking-wide"
                      >
                        GF-101: DOWNTOWN DELIVERY ZONE
                      </text>
                      <circle cx="140" cy="140" r="3" fill="#75c3ff" />
                      <circle cx="440" cy="110" r="3" fill="#75c3ff" />
                      <circle cx="510" cy="340" r="3" fill="#75c3ff" />
                      <circle cx="190" cy="390" r="3" fill="#75c3ff" />
                    </g>

                    <g id="geofence-port">
                      <polygon
                        points="560,260 740,240 760,470 540,450"
                        fill="#ba1a1a"
                        fillOpacity="0.28"
                        stroke="#ba1a1a"
                        strokeWidth="2.5"
                        strokeDasharray="8,6"
                        strokeLinejoin="round"
                      />
                      <text
                        x="575"
                        y="290"
                        fill="#ffdad6"
                        className="font-mono text-[11px] font-bold tracking-wider"
                      >
                        RESTRICTED ZONE (GF-102)
                      </text>
                      <text
                        x="575"
                        y="306"
                        fill="#ffdad6"
                        opacity="0.8"
                        className="font-mono text-[9px] uppercase"
                      >
                        Entry strictly prohibited
                      </text>
                    </g>

                    <g id="geofence-bridge">
                      <polygon
                        points="630,90 920,40 940,120 650,170"
                        fill="#c05621"
                        fillOpacity="0.2"
                        stroke="#ed8936"
                        strokeWidth="1.8"
                        strokeDasharray="4,4"
                      />
                      <text
                        x="690"
                        y="115"
                        fill="#feebc8"
                        className="font-mono text-[10px] font-semibold"
                      >
                        GF-103: TOLL CORRIDOR
                      </text>
                    </g>

                    <polyline
                      id="vehicle-trail"
                      fill="none"
                      stroke="#75c3ff"
                      strokeWidth="2"
                      strokeDasharray="3,5"
                      strokeLinecap="round"
                      opacity="0.8"
                      points={trailPointsStr}
                    />

                    <g id="trail-dots">
                      {history.slice(0, -1).map((pt, idx) => (
                        <circle
                          key={`${pt.x}-${pt.y}-${idx}`}
                          cx={pt.x}
                          cy={pt.y}
                          r="3"
                          fill="#75c3ff"
                          opacity={(0.2 + idx * 0.1).toString()}
                        />
                      ))}
                    </g>

                    <g
                      id="vehicle-marker"
                      transform={`translate(${mapX}, ${mapY})`}
                      className={`transition-transform duration-300 ease-out ${
                        isCenteredPulse ? "scale-125" : ""
                      }`}
                    >
                      <circle
                        cx="0"
                        cy="0"
                        r="22"
                        fill="none"
                        stroke="#75c3ff"
                        strokeWidth="1.5"
                        opacity="0.4"
                        className="animate-ping"
                        style={{ animationDuration: "2.2s" }}
                      />
                      <circle
                        cx="0"
                        cy="0"
                        r="14"
                        fill="#006496"
                        fillOpacity="0.4"
                      />

                      <g
                        id="vehicle-heading-cone"
                        transform={`rotate(${heading})`}
                      >
                        <polygon
                          points="0,-28 -8,-12 8,-12"
                          fill="#75c3ff"
                          opacity="0.9"
                        />
                        <line
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="-26"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      </g>

                      <circle
                        cx="0"
                        cy="0"
                        r="7"
                        fill="#0a2463"
                        stroke="#ffffff"
                        strokeWidth="2"
                      />

                      <g transform="translate(14, -18)">
                        <rect
                          width="118"
                          height="22"
                          rx="4"
                          fill="#061623"
                          fillOpacity="0.92"
                        />
                        <text
                          x="8"
                          y="15"
                          fill="#ffffff"
                          className="font-mono text-[10px] font-bold tracking-tight"
                        >
                          KA-01-AB-1234
                        </text>
                      </g>
                    </g>
                  </svg>

                  {/* Floating Live Map Controls Overlay (Top Right) */}
                  <div className="absolute top-4 right-4 flex flex-col gap-2 pointer-events-auto">
                    <div className="flex items-center bg-[#061623]/90 backdrop-blur-md px-3 py-1.5 rounded-lg text-primary-fixed font-mono text-[11px] gap-2 shadow-md">
                      <span className="w-2 h-2 rounded-full bg-secondary" />
                      <span id="hud-coords">
                        {lat.toFixed(5)}° N, {lng.toFixed(5)}° W
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                      <button
                        id="map-zoom-in"
                        type="button"
                        title="Zoom In"
                        className="w-8 h-8 rounded-lg bg-[#061623]/80 hover:bg-[#061623] text-primary-fixed flex items-center justify-center transition-colors shadow-sm"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          add
                        </span>
                      </button>
                      <button
                        id="map-zoom-out"
                        type="button"
                        title="Zoom Out"
                        className="w-8 h-8 rounded-lg bg-[#061623]/80 hover:bg-[#061623] text-primary-fixed flex items-center justify-center transition-colors shadow-sm"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          remove
                        </span>
                      </button>
                      <button
                        id="map-center-veh"
                        type="button"
                        title="Center on Vehicle"
                        onClick={handleCenterVehicle}
                        className="w-8 h-8 rounded-lg bg-secondary text-on-secondary flex items-center justify-center hover:bg-secondary-container hover:text-on-secondary-container transition-colors shadow-sm"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          my_location
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Floating Active Boundary Warning Alert (Top Left) */}
                  <div className="absolute top-4 left-4 pointer-events-none">
                    {inRestricted ? (
                      <div
                        id="boundary-alert-badge"
                        className="flex items-center gap-space-sm px-space-md py-2 rounded-lg bg-error-container text-on-error-container backdrop-blur-md shadow-md animate-pulse"
                      >
                        <span className="material-symbols-outlined text-[20px] text-error">
                          warning
                        </span>
                        <div className="flex flex-col">
                          <span
                            id="badge-title"
                            className="font-label-sm text-label-sm font-bold tracking-tight uppercase"
                          >
                            CRITICAL BREACH DETECTED
                          </span>
                          <span
                            id="badge-desc"
                            className="font-body-sm text-body-sm font-medium"
                          >
                            Inside GF-102: Port Restricted Zone! Violations
                            Logged.
                          </span>
                        </div>
                      </div>
                    ) : inDowntown ? (
                      <div
                        id="boundary-alert-badge"
                        className="flex items-center gap-space-sm px-space-md py-2 rounded-lg bg-secondary-container/95 text-on-secondary-container backdrop-blur-md shadow-md"
                      >
                        <span className="material-symbols-outlined text-[20px] text-secondary">
                          verified_user
                        </span>
                        <div className="flex flex-col">
                          <span
                            id="badge-title"
                            className="font-label-sm text-label-sm font-bold tracking-tight uppercase"
                          >
                            GEOFENCE STATUS
                          </span>
                          <span
                            id="badge-desc"
                            className="font-body-sm text-body-sm font-medium"
                          >
                            Inside Downtown Delivery Zone (GF-101)
                          </span>
                        </div>
                      </div>
                    ) : inToll ? (
                      <div
                        id="boundary-alert-badge"
                        className="flex items-center gap-space-sm px-space-md py-2 rounded-lg bg-[#feebc8] text-[#7b341e] backdrop-blur-md shadow-md"
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          toll
                        </span>
                        <div className="flex flex-col">
                          <span
                            id="badge-title"
                            className="font-label-sm text-label-sm font-bold tracking-tight uppercase"
                          >
                            CORRIDOR TRANSIT
                          </span>
                          <span
                            id="badge-desc"
                            className="font-body-sm text-body-sm font-medium"
                          >
                            Inside Bay Bridge Toll Corridor (GF-103)
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div
                        id="boundary-alert-badge"
                        className="flex items-center gap-space-sm px-space-md py-2 rounded-lg bg-surface-container-high/90 text-on-surface backdrop-blur-md shadow-md"
                      >
                        <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                          explore
                        </span>
                        <div className="flex flex-col">
                          <span
                            id="badge-title"
                            className="font-label-sm text-label-sm font-bold tracking-tight uppercase"
                          >
                            OPEN ROUTE
                          </span>
                          <span
                            id="badge-desc"
                            className="font-body-sm text-body-sm font-medium"
                          >
                            Outside managed operational geofences
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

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
                  <div className="absolute bottom-4 right-4 bg-[#061623]/92 backdrop-blur-md p-space-md rounded-xl shadow-xl flex flex-col items-center gap-space-sm w-56">
                    <div className="flex items-center justify-between w-full text-primary-fixed font-label-sm text-label-sm pb-1">
                      <span className="font-semibold uppercase tracking-wider text-[10px] text-secondary-container">
                        Manual Stepper
                      </span>
                      <span
                        id="step-distance-label"
                        className="font-mono text-secondary-fixed"
                      >
                        {stepSizeMeters}m
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1 w-full text-center">
                      {STEP_OPTIONS.map((stepVal) => {
                        const isSelected = stepSizeMeters === stepVal;
                        return (
                          <button
                            key={stepVal}
                            type="button"
                            data-step={stepVal}
                            onClick={() => setStepSizeMeters(stepVal)}
                            className={`step-btn py-1 rounded font-mono text-[11px] transition-colors ${
                              isSelected
                                ? "bg-secondary text-on-secondary font-semibold"
                                : "bg-[#1c2a39] text-primary-fixed hover:bg-secondary"
                            }`}
                          >
                            {stepVal}m
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-28 h-28 my-1">
                      <button
                        id="dpad-up"
                        type="button"
                        title="Move North"
                        onClick={() => stepDirection(0, -1, 0)}
                        className="absolute top-0 left-9 w-10 h-10 rounded-lg bg-[#1c2a39] hover:bg-secondary text-primary-fixed hover:text-on-secondary flex items-center justify-center transition-all active:scale-95 shadow-md"
                      >
                        <span className="material-symbols-outlined text-[22px]">
                          keyboard_arrow_up
                        </span>
                      </button>

                      <button
                        id="dpad-left"
                        type="button"
                        title="Move West"
                        onClick={() => stepDirection(-1, 0, 270)}
                        className="absolute top-9 left-0 w-10 h-10 rounded-lg bg-[#1c2a39] hover:bg-secondary text-primary-fixed hover:text-on-secondary flex items-center justify-center transition-all active:scale-95 shadow-md"
                      >
                        <span className="material-symbols-outlined text-[22px]">
                          keyboard_arrow_left
                        </span>
                      </button>

                      <div className="absolute top-9 left-9 w-10 h-10 rounded-lg bg-[#0a2463] flex items-center justify-center text-secondary-container">
                        <span className="material-symbols-outlined text-[16px]">
                          navigation
                        </span>
                      </div>

                      <button
                        id="dpad-right"
                        type="button"
                        title="Move East"
                        onClick={() => stepDirection(1, 0, 90)}
                        className="absolute top-9 right-0 w-10 h-10 rounded-lg bg-[#1c2a39] hover:bg-secondary text-primary-fixed hover:text-on-secondary flex items-center justify-center transition-all active:scale-95 shadow-md"
                      >
                        <span className="material-symbols-outlined text-[22px]">
                          keyboard_arrow_right
                        </span>
                      </button>

                      <button
                        id="dpad-down"
                        type="button"
                        title="Move South"
                        onClick={() => stepDirection(0, 1, 180)}
                        className="absolute bottom-0 left-9 w-10 h-10 rounded-lg bg-[#1c2a39] hover:bg-secondary text-primary-fixed hover:text-on-secondary flex items-center justify-center transition-all active:scale-95 shadow-md"
                      >
                        <span className="material-symbols-outlined text-[22px]">
                          keyboard_arrow_down
                        </span>
                      </button>
                    </div>

                    <span className="text-[10px] text-on-tertiary-container font-mono">
                      Use arrow keys or WASD
                    </span>
                  </div>
                </div>

                {/* Map Legend & Coordinate Quick Reference Bar */}
                <div className="flex flex-wrap items-center justify-between gap-space-md px-space-md py-space-sm bg-surface-container-lowest rounded-xl shadow-sm">
                  <div className="flex items-center gap-space-lg flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-secondary-container opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        GF-101 Downtown Delivery (Valid)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-error opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        GF-102 Port Authority (Critical Breach)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 rounded bg-[#ed8936] opacity-80" />
                      <span className="font-body-sm text-body-sm text-on-surface">
                        GF-103 Bridge Toll Corridor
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
                <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm flex flex-col gap-space-md">
                  <div className="flex items-center justify-between pb-space-xs">
                    <div className="flex items-center gap-space-xs">
                      <span className="material-symbols-outlined text-secondary">
                        tune
                      </span>
                      <h2 className="font-title-md text-title-md text-primary">
                        Vehicle Control Deck
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-mono text-[11px] font-semibold">
                      SYNC MODE
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="select-vehicle"
                      className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider"
                    >
                      Target Vehicle
                    </label>
                    <div className="relative">
                      <select
                        id="select-vehicle"
                        value={vehicleId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setVehicleId(nextId);
                          pushAlert(
                            "VEHICLE_SELECT",
                            `Tracking context switched to vehicle: ${nextId}`
                          );
                        }}
                        className="w-full bg-surface-container-low text-on-surface font-body-md text-body-md rounded-lg px-space-md py-2.5 appearance-none focus:outline-none focus:bg-surface-container-high transition-colors"
                      >
                        <option value="veh_456">
                          KA-01-AB-1234 (John Doe - Delivery Van)
                        </option>
                        <option value="veh_892">
                          NY-409-VAN (Sarah Miller - Sprinter)
                        </option>
                        <option value="veh_104">
                          TX-771-CAR (Robert Chen - EV Sedan)
                        </option>
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-2.5 pointer-events-none text-on-surface-variant text-[20px]">
                        expand_more
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-space-md">
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-sm text-label-sm text-on-surface-variant flex justify-between">
                        <span>LATITUDE</span>
                        <span className="font-mono text-[10px] text-secondary">
                          ±0.0010°
                        </span>
                      </label>
                      <div className="flex items-center rounded-lg bg-surface-container-low overflow-hidden">
                        <input
                          id="input-lat"
                          type="number"
                          step="0.0001"
                          value={Number(lat).toFixed(4)}
                          onChange={handleLatInputChange}
                          className="w-full bg-transparent px-2.5 py-2 font-mono text-body-md text-primary focus:outline-none"
                        />
                        <div className="flex flex-col pr-1">
                          <button
                            id="lat-up"
                            type="button"
                            title="Nudge North"
                            onClick={() => handleNudge(0.001, 0)}
                            className="px-1 text-on-surface-variant hover:text-secondary text-[12px] leading-none"
                          >
                            ▲
                          </button>
                          <button
                            id="lat-down"
                            type="button"
                            title="Nudge South"
                            onClick={() => handleNudge(-0.001, 0)}
                            className="px-1 text-on-surface-variant hover:text-secondary text-[12px] leading-none"
                          >
                            ▼
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-sm text-label-sm text-on-surface-variant flex justify-between">
                        <span>LONGITUDE</span>
                        <span className="font-mono text-[10px] text-secondary">
                          ±0.0010°
                        </span>
                      </label>
                      <div className="flex items-center rounded-lg bg-surface-container-low overflow-hidden">
                        <input
                          id="input-lng"
                          type="number"
                          step="0.0001"
                          value={Number(lng).toFixed(4)}
                          onChange={handleLngInputChange}
                          className="w-full bg-transparent px-2.5 py-2 font-mono text-body-md text-primary focus:outline-none"
                        />
                        <div className="flex flex-col pr-1">
                          <button
                            id="lng-up"
                            type="button"
                            title="Nudge East"
                            onClick={() => handleNudge(0, 0.001)}
                            className="px-1 text-on-surface-variant hover:text-secondary text-[12px] leading-none"
                          >
                            ▲
                          </button>
                          <button
                            id="lng-down"
                            type="button"
                            title="Nudge West"
                            onClick={() => handleNudge(0, -0.001)}
                            className="px-1 text-on-surface-variant hover:text-secondary text-[12px] leading-none"
                          >
                            ▼
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-space-md pt-1">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex justify-between items-center">
                        <label
                          htmlFor="slider-speed"
                          className="font-label-sm text-label-sm text-on-surface-variant uppercase"
                        >
                          Speed
                        </label>
                        <span
                          id="speed-display"
                          className="font-mono font-semibold text-primary text-body-sm"
                        >
                          {speed} km/h
                        </span>
                      </div>
                      <input
                        id="slider-speed"
                        type="range"
                        min="0"
                        max="140"
                        value={speed}
                        onChange={(e) => setSpeed(parseInt(e.target.value, 10))}
                        className="w-full accent-primary h-1.5 bg-surface-container-highest rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-on-surface-variant font-mono">
                        <span>0</span>
                        <span>70</span>
                        <span>140</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex justify-between items-center">
                        <label
                          htmlFor="slider-heading"
                          className="font-label-sm text-label-sm text-on-surface-variant uppercase"
                        >
                          Heading
                        </label>
                        <span
                          id="heading-display"
                          className="font-mono font-semibold text-secondary text-body-sm"
                        >
                          {headingLabel}
                        </span>
                      </div>
                      <input
                        id="slider-heading"
                        type="range"
                        min="0"
                        max="360"
                        value={heading}
                        onChange={(e) => {
                          const deg = parseInt(e.target.value, 10);
                          setHeading(deg);
                          setHeadingLabel(`${deg}°`);
                        }}
                        className="w-full accent-secondary h-1.5 bg-surface-container-highest rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-on-surface-variant font-mono">
                        <span>0°</span>
                        <span>180°</span>
                        <span>360°</span>
                      </div>
                    </div>
                  </div>

                  <button
                    id="btn-dispatch-ping"
                    type="button"
                    onClick={handleDispatchPing}
                    className="mt-2 w-full py-3 px-space-md rounded-lg bg-primary hover:bg-[#1e3a8a] text-on-primary flex items-center justify-center gap-space-sm transition-all shadow-md active:scale-[0.99] group"
                  >
                    <span className="material-symbols-outlined text-[20px] text-secondary-container group-hover:translate-x-0.5 transition-transform">
                      send
                    </span>
                    <span className="font-label-md text-label-md tracking-wide font-semibold">
                      Send Location Ping (POST /vehicles/location)
                    </span>
                  </button>
                </div>

                {/* CARD 2: Instant Response & Geofence Containment Inspector */}
                <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm flex flex-col gap-space-sm">
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center gap-space-xs">
                      <span className="material-symbols-outlined text-secondary">
                        data_object
                      </span>
                      <h3 className="font-title-md text-title-md text-primary">
                        Response Inspector
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-mono text-[11px] font-bold">
                      <span>200 OK</span>
                      <span className="text-on-surface-variant opacity-60">
                        |
                      </span>
                      <span id="res-duration">{latencyMs}ms</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Containment Status
                    </span>
                    <div
                      id="containment-tags"
                      className="flex flex-wrap gap-1.5"
                    >
                      {inRestricted ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-error" />
                          GF-102: PORT RESTRICTED (BREACH)
                        </span>
                      ) : inDowntown ? (
                        <>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                            GF-101: Downtown Delivery Zone (INSIDE)
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm">
                            GF-102: Port Restricted (CLEAR)
                          </span>
                        </>
                      ) : inToll ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fed7aa] text-[#7b341e] font-label-sm text-label-sm font-semibold">
                          GF-103: Toll Corridor (ACTIVE)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm">
                          Unassigned Corridor
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 mt-1">
                    <div className="flex items-center justify-between text-on-surface-variant">
                      <span className="font-label-sm text-label-sm uppercase tracking-wider">
                        Payload Response Body
                      </span>
                      <button
                        id="btn-copy-json"
                        type="button"
                        onClick={handleCopyJson}
                        className="text-secondary hover:text-primary transition-colors text-[11px] font-mono flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[13px]">
                          {copiedJson ? "check" : "content_copy"}
                        </span>
                        <span>{copiedJson ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <div className="p-space-md rounded-lg bg-[#061623] text-[#75c3ff] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-40 shadow-inner select-all">
                      <pre id="json-terminal-content">{payloadJson}</pre>
                    </div>
                  </div>
                </div>

                {/* CARD 3: Real-Time Event Trigger Monitor (WebSocket Live Feed) */}
                <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm flex flex-col gap-space-sm flex-1">
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center gap-space-xs">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-error" />
                      </span>
                      <h3 className="font-title-md text-title-md text-primary">
                        Live Alerts Stream (WebSocket)
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] text-on-surface-variant">
                      topic: /ws/alerts
                    </span>
                  </div>

                  <div
                    id="alerts-log"
                    className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1"
                  >
                    {alertsLog.map((item) => {
                      const isBreach = item.type === "CRITICAL_BREACH";
                      const isEntry = item.id === "init-entry";

                      if (isBreach) {
                        return (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg bg-error-container text-on-error-container flex flex-col gap-1 shadow-sm transition-all"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1 font-mono text-[11px] font-bold">
                                <span className="material-symbols-outlined text-[16px] text-error">
                                  warning
                                </span>
                                <span>BREACH DETECTED</span>
                              </div>
                              <span className="font-mono text-[10px] opacity-80">
                                {item.time}
                              </span>
                            </div>
                            <p className="font-body-sm text-body-sm text-on-error-container">
                              {item.highlightVehicle ? (
                                <>
                                  Vehicle{" "}
                                  <strong>{item.highlightVehicle}</strong>{" "}
                                  breached GF-102 (Port Restricted Zone).
                                  Dispatch automated SMS alert queued.
                                </>
                              ) : (
                                item.message
                              )}
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-lg bg-surface-container-low text-on-surface flex flex-col gap-1 transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1 font-mono text-[11px] font-semibold text-secondary">
                              <span className="material-symbols-outlined text-[16px]">
                                {isEntry ? "login" : "radar"}
                              </span>
                              <span>{item.type}</span>
                            </div>
                            <span className="font-mono text-[10px] text-on-surface-variant">
                              {item.time}
                            </span>
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant">
                            {isEntry ? (
                              <>
                                Entered{" "}
                                <strong>{item.highlightGeofence}</strong>.
                                Telemetry sync confirmed at 1.42ms.
                              </>
                            ) : (
                              item.message
                            )}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}