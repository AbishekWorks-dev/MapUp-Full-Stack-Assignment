import { useState } from "react";

import {
  MapContainer,
  TileLayer,
  Polygon,
  CircleMarker,
  useMapEvents
} from "react-leaflet";

import "leaflet/dist/leaflet.css";
import "./GeofenceMap.scss";

function MapClickHandler({ isDrawing, onMapClick }) {
  useMapEvents({
    click(event) {
      if (!isDrawing) return;

      onMapClick([
        event.latlng.lat,
        event.latlng.lng
      ]);
    }
  });

  return null;
}

function GeofenceMap() {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");

  const [isDrawing, setIsDrawing] = useState(false);
  const [points, setPoints] = useState([]);

  const validatePolygon = (points) => {
  if (points.length < 3) {
    return "Select at least 3 distinct boundary points.";
  }

  const closedPolygon = [...points, points[0]];

  if (closedPolygon.length < 4) {
    return "Polygon must contain at least 4 points.";
  }

  const isClosed =
    JSON.stringify(closedPolygon[0]) ===
    JSON.stringify(closedPolygon[closedPolygon.length - 1]);

  if (!isClosed) {
    return "Polygon must be closed.";
  }

  for (const [lat, lng] of closedPolygon) {
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return "Invalid latitude or longitude.";
    }
  }

  return null;
};

  const handleMapClick = (position) => {
    setPoints((previous) => [...previous, position]);
  };

  const startDrawing = () => {
    setPoints([]);
    setIsDrawing(true);
  };

  const undoLastPoint = () => {
    setPoints((previous) => previous.slice(0, -1));
  };

  const clearDrawing = () => {
    setPoints([]);
    setIsDrawing(false);
  };

  const handleSave = () => {


    if (!name.trim()) {
      alert("Please enter a geofence name.");
      return;
    }

    if (!category) {
      alert("Please select a category.");
      return;
    }

    // Three distinct points + repeated first point = 4 entries
    if (points.length < 3) {
      alert("Please select at least 3 boundary points.");
      return;
    }

  const error = validatePolygon(points);

  if (error) {
    alert(error);
    return;
  }

  const payload = {
    name: name.trim(),
    category,
    coordinates: [...points, points[0]]
  };

  console.log(payload);

    // Next step: POST this payload to your Go API.
  };

  const displayPolygon =
    points.length >= 3
      ? [...points, points[0]]
      : [];

  return (
    <div className="geofence-layout">

      {/* LEFT SIDE: FORM */}
      <aside className="geofence-panel">

        <h2>Create Geofence</h2>

        <label>Geofence Name</label>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Chennai Warehouse"
        />

        <label>Category</label>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Select category</option>

          {/* Replace these examples with the exact
              four allowed categories in your assignment. */}
          <option value="warehouse">Warehouse</option>
          <option value="delivery_zone">Delivery Zone</option>
          <option value="restricted_area">Restricted Area</option>
          <option value="other">Other</option>
        </select>

        <div className="drawing-actions">

          <button onClick={startDrawing}>
            Draw Boundary
          </button>

          <button
            onClick={undoLastPoint}
            disabled={!points.length}
          >
            Undo Last Point
          </button>

          <button onClick={clearDrawing}>
            Clear Boundary
          </button>

        </div>

        <p>
          Selected points: {points.length}
        </p>

        <button
          onClick={handleSave}
          disabled={isDrawing}
        >
          Save Geofence
        </button>

      </aside>

      {/* RIGHT SIDE: MAP */}
      <div className="geofence-map-container">

        <MapContainer
          center={[13.0827, 80.2707]}
          zoom={15}
          className="geofence-map"
        >

          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapClickHandler
            isDrawing={isDrawing}
            onMapClick={handleMapClick}
          />

          {points.map((point, index) => (
            <CircleMarker
              key={index}
              center={point}
              radius={6}
              pathOptions={{ color: "blue" }}
            />
          ))}

          {displayPolygon.length > 0 && (
            <Polygon
              positions={displayPolygon}
              pathOptions={{
                color: "blue",
                fillColor: "blue",
                fillOpacity: 0.2
              }}
            />
          )}

        </MapContainer>

      </div>

    </div>
  );
}

export default GeofenceMap;

