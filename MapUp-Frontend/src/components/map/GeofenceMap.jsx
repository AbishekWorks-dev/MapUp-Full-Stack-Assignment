import { useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./GeofenceMap.scss";
import {
  RenderCircle,
  RenderCorridorDrawing,
  RenderPolygon,
} from "../BoundaryType/renderType";
// import { createGeofence } from "../../services/api";
import { GeometryPanel } from "../GeometryCalculations/GeometryPanel";
import { LiveVehiclesMap } from "../Track/LiveVehiclesMap";
import { SimulationControlPanel } from "../GeometryCalculations/SimulationControlPanel";
import VehicleRegistrationForm from "../VehicleRegistrationForm";
import { createGeofence } from "../../services/api";

const DEFAULT_CENTER = [13.0827, 80.2707];

// These labels are taken from the supplied HTML mockup.
// Replace their values with the exact four category values from the assignment brief.
const CATEGORY_OPTIONS = [
  { value: "logistics_hub", label: "Logistics Hub / High Priority" },
  { value: "restricted_zone", label: "Restricted Military & Depot Zone" },
  { value: "hazard_corridor", label: "Hazard & Dense Pedestrian Corridor" },
  { value: "delivery_buffer", label: "Free Delivery Buffer Sector" },
];

// const SAMPLE_VEHICLES = [
//   {
//     id: "TRUCK-1092",
//     position: [13.0841, 80.2709],
//     speed: 32,
//     status: "normal",
//   },
//   {
//     id: "TN-01-V-8491",
//     position: [13.0829, 80.2695],
//     speed: 28,
//     status: "normal",
//   },
//   {
//     id: "VAN-402",
//     position: [13.0851, 80.2721],
//     speed: 54,
//     status: "warning",
//   },
//   {
//     id: "TRUCK-2088",
//     position: [13.0809, 80.2683],
//     speed: 19,
//     status: "idle",
//   },
// ];

function createVehicleIcon(status) {
  const color =
    status === "warning"
      ? "#ef4444"
      : status === "idle"
        ? "#94a3b8"
        : "#34d399";

  return L.divIcon({
    className: "vehicle-marker-wrapper",
    html: `<div class="vehicle-marker vehicle-marker--${status}" style="--marker-color:${color}"><span>▲</span></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

// function MapClickHandler({ drawing, onAddPoint }) {
//   useMapEvents({
//     click(event) {
//       if (drawing) {
//         onAddPoint([event.latlng.lat, event.latlng.lng]);
//       }
//     },
//   });

//   return null;
// }

function MapControls() {
  const map = useMap();

  const recenter = () => map.setView(DEFAULT_CENTER, 14);

  return (
    <div className="gm-map-controls" aria-label="Map controls">
      <div className="gm-zoom-control">
        <button type="button" onClick={() => map.zoomIn()} aria-label="Zoom in">
          +
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label="Zoom out"
        >
          −
        </button>
      </div>
      <button
        type="button"
        className="gm-icon-control"
        onClick={recenter}
        title="Recenter Chennai"
        aria-label="Recenter map"
      >
        ◎
      </button>
    </div>
  );
}

// function formatCoordinate(value) {
//   return Number(value).toFixed(5);
// }

function validatePolygon(points) {
  if (points.length < 3) {
    return "Add at least 3 distinct boundary vertices.";
  }

  for (const point of points) {
    const [lat, lng] = point;
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return "A boundary point has an invalid latitude or longitude.";
    }
  }

  return "";
}
function MapClickHandler({
  drawing,
  geometryMode,
  onAddPoint,
  onCircleComplete,
  setSavedBoundary,
  setCorridorPoints,
}) {
  const [circleCenter, setCircleCenter] = useState(null);
  useMapEvents({
    click(event) {
      if (!drawing) return;

      const { lat, lng } = event.latlng;
      // onAddPoint([lat, lng]);

      // 1. Polygon & Road Corridor: Collect points one by one
      if (geometryMode === "polygon" || geometryMode === "corridor") {
        if (geometryMode === "polygon") {
          onAddPoint([lat, lng]);
        }

        // if (geometryMode === "corridor" && !internalCorridor) {
        //   setInternalCorridor([[lat, lng]]);
        //   setCorridorPoints([lat, lng]);
        // } else if (geometryMode === "corridor" && internalCorridor) {
        //   setInternalCorridor(null);
        //   // setCorridorPoints([...corridorPoints , lat, lng])
        //   setCorridorPoints(prevPoints => [[...prevPoints], [lat, lng]]);
        // }
        if (geometryMode === "corridor") {
          // setInternalCorridor(prevPoints => [[...prevPoints], [lat, lng]]);
          // setCorridorPoints([...internalCorridor] , [lat, lng])

          // // setCorridorPoints(prevPoints =>[[...prevPoints] ,[lat, lng] ])
          // setCorridorPoints((prevPoints) =>
          //   [...prevPoints, [lat, lng]].filter(
          //     (subArray) => subArray.length > 0,
          //   ),
          // );
          setCorridorPoints((prevPoints) => [...prevPoints, [lat, lng]]);
        }
      }

      //2. Radial Circle: Two-step click (Center -> Radius)
      else if (geometryMode === "circle") {
        if (!circleCenter) {
          // Step 1: Set the center point
          setCircleCenter({ latitude: lat, longitude: lng });
          // setSavedBoundary([{ latitude: lat, longitude: lng }]);
          setSavedBoundary([lat, lng]);
        } else {
          // Step 2: Calculate radius distance from center to second click point
          const R = 6371e3; // Earth radius in meters
          const φ1 = (circleCenter.latitude * Math.PI) / 180;
          const φ2 = (lat * Math.PI) / 180;
          const Δφ = ((lat - circleCenter.latitude) * Math.PI) / 180;
          const Δλ = ((lng - circleCenter.longitude) * Math.PI) / 180;

          const a =
            Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          const radiusMeters = Math.round(R * c);

          // Complete circle object
          onCircleComplete({
            center: circleCenter,
            radiusMeters: radiusMeters,
          });
          setSavedBoundary([]);
          // Reset center for next circle
          setCircleCenter(null);
        }
      }
    },
  });

  return null;
}

export default function GeofenceMap({ showTab }) {
  const [errorState, setErrorState] = useState({
    error: null,
    loading: false,
  });
  const [name, setName] = useState("Chennai Central Rail Logistics Zone");
  const [category, setCategory] = useState(CATEGORY_OPTIONS[0].value);
  const [geometryMode, setGeometryMode] = useState("polygon");
  const [drawing, setDrawing] = useState(true);
  const [points, setPoints] = useState([]);
  const [circleData, setCircleData] = useState({ isCircle: false, zone: {} });

  const [savedBoundary, setSavedBoundary] = useState([]);
  // const [roadSnapping, setRoadSnapping] = useState(false);
  const [notice, setNotice] = useState("");
  const [corridorPoints, setCorridorPoints] = useState([]);
  const [isSimulate, setSimulate] = useState(false);
  const polygonForDisplay = useMemo(() => {
    if (points.length < 3) return [];
    return [...points, points[0]];
  }, [points]);

  // Register
  const [registerVehicle, setRegisterVehicle] = useState({
    vehicleId: "",
    latitude: "",
    longitude: "",
  });
  console.log("corridorPoints",corridorPoints)
  const handleChange = (e) => {
    const { name, value } = e.target;

    setRegisterVehicle((prev) => ({
      ...prev,
      [name]: value,
    }));
  };
  const currentBoundary = points.length
    ? points
    : corridorPoints
      ? corridorPoints
      : savedBoundary;
  // const validationMessage = validatePolygon(points);
  // const isPolygonValid = points.length >= 3 && !validationMessage;
  // const distinctVertices = points.length;

  const addPoint = (point) => {
    setPoints((previous) => [...previous, point]);
    setSavedBoundary([]);
    setNotice("");
  };

  const startDrawing = () => {
    setPoints([]);
    setSavedBoundary([]);
    setDrawing(true);
    // setGeometryMode("polygon");
    setNotice("Drawing active — click on the map to add vertices.");
  };

  const undoVertex = () => {
    setPoints((previous) => previous.slice(0, -1));
    setNotice("Last vertex removed.");
  };

  const clearBoundary = () => {
    setPoints([]);
    setSavedBoundary([]);
    setCircleData({ isCircle: false, zone: null });
    setCorridorPoints([]);
    setDrawing(false);
    setNotice("Boundary cleared.");
  };

  const finishDrawing = () => {
    const error = validatePolygon(points);
    if (error) {
      setNotice(error);
      return;
    }
    setDrawing(false);
    setNotice("Polygon is ready. Review the details and save it.");
  };

  const handleSave = async () => {
    if (showTab === "REGISTER ASSETS") {
      // e.preventDefault();
      // setLoading(true);
      // setError(null);
      setErrorState({
        error: null,
        loading: true,
      });
      const backendUrl =
        import.meta.env.VITE_API_URL || "http://localhost:8080";

      try {
        const response = await fetch(`${backendUrl}/api/vehicles/upsert`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: registerVehicle?.vehicleId,
            latitude: parseFloat(registerVehicle?.latitude),
            longitude: parseFloat(registerVehicle?.longitude),
            status: "active",
          }),
        });

        if (!response.ok) {
          throw new Error("Failed to register vehicle on backend");
        }

        const newVehicle = await response.json();
        setRegisterVehicle({
          vehicleId: "",
          latitude: "",
          longitude: "",
        });
      } catch (err) {
        setErrorState({
          error: err.message,
          loading: false,
        });
      } finally {
        setErrorState({
          error: null,
          loading: false,
        });
      }
    } else if (showTab === "GEOFENCE BUILDER") {
      debugger;
      const error = validatePolygon(points);
      if (!name.trim()) {
        setNotice("Enter a geofence name before saving.");
        return;
      }
      if (!category) {
        setNotice("Select a category before saving.");
        return;
      }
      if (error) {
        setNotice(error);
        return;
      }

      const closedCoordinates = [...points, points[0]];
      let payload = {};
      if (geometryMode === "polygon") {
        payload = {
          name: name.trim(),
          category,
          coordinates: closedCoordinates,
          shape_type: "polygon",
          radius : 0.0
        };
      } else if (geometryMode === "circle") {
        //zone.center.latitude
        //zone.radiusMeters
        payload = {
          name: name.trim(),
          category,
          coordinates: [circleData?.zone?.center?.latitude , circleData?.zone?.center?.longitude],
          shape_type: "circle",
          radius : circleData?.zone.radiusMeters
        };
      } else {
        payload = {
          name: name.trim(),
          shape_type: "corridor",
          category,
          coordinates: [corridorPoints],
          radius: 30.0,
        };
      }

      const response = await createGeofence(payload);

      // This component does not assume an API endpoint. The parent can pass onSave.
      // if (typeof onSave === "function") {
      //   onSave(payload);
      // } else {
      //   console.info("Geofence payload (connect this to your API):", payload);
      // }
      
      setSavedBoundary(closedCoordinates);
      setDrawing(false);
      setNotice(
        "Geofence draft is ready. API persistence is not configured yet.",
      );
    }
  };

  const discardDraft = () => {
    setName("");
    setCategory("");
    setPoints([]);
    setSavedBoundary([]);
    setDrawing(false);
    setNotice("Draft discarded.");
  };

  // Inside your main component:
  const handleCircleCompleted = async (circleData) => {
    const { latitude, longitude } = circleData.center;
    let geofenceName = "";
    let geofenceCategory = "";
    setCircleData({ isCircle: true, zone: circleData });
    const payload = {
      name: geofenceName || "Untitled Circle Zone",
      category: geofenceCategory || "Logistics Hub",
      type: "circle",
      geometry: {
        type: "Point", // Center point stored for PostGIS spatial indexing
        coordinates: [longitude, latitude],
      },
      radius_meters: circleData.radiusMeters,
    };
    console.log(payload);

    // try {
    //   console.log("Sending circle geofence to backend:", payload);
    //   // eslint-disable-next-line no-unused-vars
    //   const response = await createGeofence(payload);

    //   // Success notification or update state with the new geofence
    //   alert("Radial circle geofence created successfully!");
    //   // fetchGeofences(); // Refresh your list
    // } catch (err) {
    //   console.error("Failed to save circle geofence:", err);
    //   alert("Error saving geofence: " + err.message);
    // }
  };

  const exportGeoJSON = () => {
    const error = validatePolygon(points);
    if (error) {
      setNotice(error);
      return;
    }

    // GeoJSON uses [longitude, latitude], unlike the assignment's UI/API order.
    const geoJson = {
      type: "Feature",
      properties: {
        name: name.trim(),
        category,
      },
      geometry: {
        type: "Polygon",
        coordinates: [[...points, points[0]].map(([lat, lng]) => [lng, lat])],
      },
    };

    const blob = new Blob([JSON.stringify(geoJson, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(name.trim() || "geofence").replace(/[^a-z0-9-_]/gi, "_")}.geojson`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice("GeoJSON exported.");
  };

  const displayedPolygon =
    points.length >= 3 ? polygonForDisplay : savedBoundary;

  const sampleCirle = {
    name: "Chennai Delivery Radius",
    category: "Radius Zone",
    type: "circle",
    center: {},
    radiusMeters: 750,
  };
  // const sampleCorridor = {
  //   name: "NH-48 Logistics Corridor",
  //   category: "Corridor Zone",
  //   type: "corridor",
  //   bufferMeters: 50,
  //   coordinates: [
  //     [13.0761, 80.2701],
  //     [13.0783, 80.2702],
  //     [13.0812, 80.2725],
  //     [13.0845, 80.275],
  //   ],
  // };

  return (
    <>
      {/* <header className="gm-header">
        <div className="gm-brand">
          <div className="gm-brand-mark" aria-hidden="true">⌁</div>
          <div className="gm-brand-copy">
            <div className="gm-brand-name">MAP<span>UP</span></div>
            <div className="gm-brand-version">CORE · GEOFENCE BUILDER</div>
          </div>
          <div className="gm-breadcrumb">FLEET OPS <span>/</span> SPATIAL DISPATCH <span>/</span> <b>GEOFENCE BUILDER</b></div>
        </div>
        <div className="gm-header-meta">
          <div className="gm-status-chip"><i /> Fleet telemetry preview</div>
          <div className="gm-user-avatar">MA</div>
        </div>
      </header> */}

      <main className="gm-workspace">
        {showTab === "GEOFENCE BUILDER" ? (
          <aside className="gm-sidebar">
            <div className="gm-sidebar-heading">
              <div className="gm-heading-icon">⌖</div>
              <div>
                <h1>Geofence Architect</h1>
                <p>Define spatial boundaries and geofence triggers.</p>
              </div>
              <span className="gm-draft-tag">DRAFT</span>
            </div>

            <div className="gm-sidebar-content">
              <section className="gm-form-section">
                <label className="gm-label" htmlFor="geofence-name">
                  Geofence name
                </label>
                <input
                  id="geofence-name"
                  className="gm-input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Ambattur Logistics Hub"
                />

                <label className="gm-label" htmlFor="geofence-category">
                  Category &amp; clearance tier
                </label>
                <select
                  id="geofence-category"
                  className="gm-input"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">Select category</option>
                  {CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="gm-helper">
                  Category options are copied from the supplied HTML mockup;
                  verify them against the assignment brief.
                </p>
              </section>

              <section className="gm-form-section">
                <div className="gm-section-title">Boundary geometry mode</div>
                <div className="gm-mode-switch">
                  <button
                    type="button"
                    className={geometryMode === "polygon" ? "active" : ""}
                    onClick={() => setGeometryMode("polygon")}
                  >
                    <span>⬡</span> Polygon
                  </button>
                  <button
                    type="button"
                    className={geometryMode === "circle" ? "active" : ""}
                    onClick={() => setGeometryMode("circle")}
                    // title="Not implemented in this polygon assignment flow"
                  >
                    <span>◯</span> Radial circle
                  </button>
                  <button
                    type="button"
                    className={geometryMode === "corridor" ? "active" : ""}
                    // title="Not implemented in this polygon assignment flow"
                    onClick={() => setGeometryMode("corridor")}
                  >
                    <span>⌁</span> Road corridor
                  </button>
                </div>
              </section>

              <section className="gm-form-section">
                <div className="gm-section-title">Editor canvas controls</div>
                <button
                  type="button"
                  className={`gm-draw-button ${drawing ? "is-active" : ""}`}
                  onClick={drawing ? finishDrawing : startDrawing}
                >
                  <span className="gm-live-dot" />
                  <span>
                    {drawing
                      ? "Drawing active: click on map"
                      : "Start drawing boundary"}
                  </span>
                  <kbd>{drawing ? "FINISH" : "DRAW"}</kbd>
                </button>
                <div className="gm-action-grid">
                  <button
                    type="button"
                    className="gm-secondary-button"
                    onClick={undoVertex}
                    disabled={!points.length}
                  >
                    ↶ <span>Undo vertex</span>
                  </button>
                  <button
                    type="button"
                    className="gm-danger-button"
                    onClick={clearBoundary}
                  >
                    × <span>Clear boundary</span>
                  </button>
                </div>
              </section>

              {/* <section className="gm-metrics-card">
              <div className="gm-metrics-heading">
                <span>Geometry calculations</span>
                <b className={isPolygonValid ? "valid" : "pending"}>
                  {isPolygonValid ? "VALID SHAPE" : "AWAITING POINTS"}
                </b>
              </div>
              <div className="gm-metrics-grid">
                <div>
                  <small>VERTICES</small>
                  <strong>{distinctVertices}</strong>
                  <em>points</em>
                </div>
                <div>
                  <small>AREA</small>
                  <strong>—</strong>
                  <em>not calculated</em>
                </div>
                <div>
                  <small>PERIMETER</small>
                  <strong>—</strong>
                  <em>not calculated</em>
                </div>
              </div>
              <p className="gm-coordinate-hint">
                Assignment minimum: 3 distinct vertices plus the closing
                coordinate.
              </p>
            </section> */}
              <GeometryPanel polygonPoints={points} />

              {/* <section className="gm-form-section gm-trigger-section">
              <div className="gm-section-title">
                Trigger policies &amp; alerts
              </div>
              <div className="gm-info-row">
                <span>Entry / exit detection</span>
                <b>Backend managed</b>
              </div>
              <div className="gm-info-row">
                <span>Alert delivery</span>
                <b>WebSocket / API</b>
              </div>
              <div className="gm-info-note">
                Configure alert rules in the alert-rules workflow. These
                controls are not part of polygon creation.
              </div>
            </section> */}

              {notice && (
                <div className="gm-notice" role="status">
                  {notice}
                </div>
              )}
            </div>
            {/* <SimulationControlPanel setSimulate={setSimulate} /> */}
            {/* <VehicleRegistrationForm /> */}
            <footer className="gm-sidebar-footer">
              <button
                type="button"
                className="gm-save-button"
                onClick={handleSave}
                disabled={drawing}
              >
                ✓ <span>Save geofence draft</span>
              </button>
              <div className="gm-footer-actions">
                <button type="button" onClick={exportGeoJSON}>
                  Export GeoJSON
                </button>
                <button type="button" onClick={discardDraft}>
                  Discard draft
                </button>
              </div>
            </footer>
          </aside>
        ) : showTab === "REGISTER ASSETS" ? (
          <aside className="gm-sidebar">
            <div className="gm-sidebar-heading">
              <div className="gm-heading-icon">⌖</div>
              <div>
                <h1>REGISTER ASSETS</h1>
                <p>Define spatial boundaries and geofence triggers.</p>
              </div>
              <span className="gm-draft-tag">DRAFT</span>
            </div>

            <div className="gm-sidebar-content">
              <section className="gm-form-section">
                <label className="gm-label" htmlFor="geofence-name">
                  Vehicle ID
                </label>
                <input
                  id="geofence-name"
                  name="vehicleId"
                  className="gm-input"
                  value={registerVehicle.vehicleId}
                  onChange={handleChange}
                  placeholder="Vehicle Id"
                />

                <label className="gm-label" htmlFor="geofence-category">
                  Latitude
                </label>
                <input
                  id="geofence-name"
                  name="latitude"
                  type="number"
                  step="any"
                  className="gm-input"
                  value={registerVehicle.latitude}
                  onChange={handleChange}
                  placeholder="13.0232323"
                />
                <label className="gm-label" htmlFor="geofence-category">
                  Latitude
                </label>
                <input
                  id="geofence-name"
                  name="longitude"
                  type="number"
                  step="any"
                  className="gm-input"
                  value={registerVehicle.longitude}
                  onChange={handleChange}
                  placeholder="12.02.222"
                />
              </section>
            </div>
            <footer className="gm-sidebar-footer">
              <button
                type="button"
                className="gm-save-button"
                onClick={handleSave}
                // disabled={drawing}
              >
                ✓ <span>Register Vehicle</span>
              </button>
            </footer>
          </aside>
        ) : null}

        <section className="gm-map-area">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={14}
            scrollWheelZoom
            className="gm-leaflet-map"
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapClickHandler
              // drawing={drawing}
              // onAddPoint={addPoint}
              drawing={drawing}
              geometryMode={geometryMode} // "polygon", "corridor", or "circle"
              onAddPoint={addPoint}
              onCircleComplete={handleCircleCompleted}
              setSavedBoundary={setSavedBoundary}
              setCorridorPoints={setCorridorPoints}
            />
            <MapControls />

            {geometryMode === "polygon" && displayedPolygon.length >= 4 ? (
              <RenderPolygon positions={displayedPolygon} />
            ) : geometryMode === "circle" ? (
              <RenderCircle
                zone={circleData?.isCircle ? circleData?.zone : sampleCirle}
              />
            ) : (
              geometryMode === "corridor" && (
                <RenderCorridorDrawing corridorPoints={corridorPoints} />
              )
            )}
            {/* {currentBoundary.map((point, index) => (
              <CircleMarker
                key={`${index}-${point[0]}-${point[1]}`}
                center={point}
                radius={6}
                pathOptions={{
                  color: "#a7f3d0",
                  weight: 2,
                  fillColor: "#07111f",
                  fillOpacity: 1,
                }}
              >
                <Popup>
                  Vertex {index + 1}
                  <br />
                  {formatCoordinate(point[0])}, {formatCoordinate(point[1])}
                </Popup>
              </CircleMarker>
            ))} */}
            {currentBoundary?.length && geometryMode === "circle" ? (
              <CircleMarker
                center={currentBoundary}
                radius={2}
                pathOptions={{
                  color: "#1d4ed8", // Stroke color
                  fillColor: "#3b82f6", // Fill color
                  fillOpacity: 0.7,
                  weight: 2,
                }}
              >
                <Popup>Clicked the CircleMarker!</Popup>
                {/* <Tooltip>Hover label [0][1]</Tooltip> */}
                //[1]
              </CircleMarker>
            ) : geometryMode === "" &&
              currentBoundary?.length &&
              currentBoundary?.length === 1 ? (
              <CircleMarker
                center={currentBoundary[0]}
                radius={2}
                pathOptions={{
                  color: "#1d4ed8", // Stroke color
                  fillColor: "#3b82f6", // Fill color
                  fillOpacity: 0.7,
                  weight: 2,
                }}
              >
                <Popup>Clicked the CircleMarker!</Popup>
                {/* <Tooltip>Hover label</Tooltip> */}
              </CircleMarker>
            ) : null}

            {/* {SAMPLE_VEHICLES.map((vehicle) => (
              <Marker
                key={vehicle.id}
                position={vehicle.position}
                icon={createVehicleIcon(vehicle.status)}
              >
                <Popup>
                  <strong>{vehicle.id}</strong>
                  <br />
                  Speed: {vehicle.speed} km/h
                  <br />
                  Demo marker — not live GPS data
                </Popup>
              </Marker>
            ))} */}
            <LiveVehiclesMap
              createVehicleIcon={createVehicleIcon}
              setSimulate={setSimulate}
              isSimulate={isSimulate}
            />
          </MapContainer>

          {/* <div className="gm-map-legend">
            <span>
              <i className="legend-geofence" /> Draft geofence
            </span>
            <span>
              <i className="legend-vehicle" /> Demo vehicles
            </span>
            <span className="gm-map-coordinates">
              CENTER: {DEFAULT_CENTER[0]}° N, {DEFAULT_CENTER[1]}° E
            </span>
          </div> */}

          {/* <div className="gm-map-bottom">
            <div className="gm-map-readout">
              <span>
                <b>VIEWPORT</b> {DEFAULT_CENTER[0].toFixed(4)}° N,{" "}
                {DEFAULT_CENTER[1].toFixed(4)}° E
              </span>
              <span>
                PROJECTION <b>EPSG:3857</b>
              </span>
              <span>{SAMPLE_VEHICLES.length} DEMO UNITS</span>
            </div>
            <div className="gm-bound-units">
              <i />
              <span>
                Map preview: <b>{SAMPLE_VEHICLES.length} demo vehicles</b>
              </span>
            </div>
          </div> */}
          {/* <div className="gm-attribution-note">
            Map tiles © CARTO · Data © OpenStreetMap contributors
          </div> */}
        </section>
      </main>
    </>
  );
}
