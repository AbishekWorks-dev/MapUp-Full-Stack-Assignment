import { useEffect, useMemo, useState } from "react";
import L from "leaflet";

import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  Polygon,
  Polyline,
} from "react-leaflet";

import { usersApi } from "../service/api";

const DEFAULT_CENTER = [12.9748, 77.5796];

// --------------------------------------------------
// Map focus controller
// --------------------------------------------------

function MapFocusController({ position }) {
  const map = useMap();

  useEffect(() => {
    if (
      !Array.isArray(position) ||
      position.length !== 2 ||
      !Number.isFinite(position[0]) ||
      !Number.isFinite(position[1])
    ) {
      return;
    }

    map.flyTo(position, 16, {
      animate: true,
      duration: 1.2,
    });
  }, [position, map]);

  return null;
}

// --------------------------------------------------
// Custom numbered GPS marker
// --------------------------------------------------

const createNumberedIcon = (number, color) => {
  return L.divIcon({
    className: "gps-numbered-marker",
    html: `
      <div style="
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: ${color};
        color: white;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: bold;
        font-size: 13px;
        border: 2px solid white;
        box-shadow: 0 2px 6px rgba(0,0,0,0.35);
      ">
        ${number}
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
};

// --------------------------------------------------
// Main Live Vehicle Map
// --------------------------------------------------

export default function LiveVehicleMap({
  vehicleId,
  latitude,
  longitude,
  vehicleNumber,
  driverName,
  timestamp,
  geofenceId,

  // GPS history received from parent
  historyPoints,
  historyLoading,
  historyError,

  // Selected GPS point
  selectedHistoryPoint,
  onSelectHistoryPoint,
}) {
  // ----------------------------------------------
  // State
  // ----------------------------------------------

  const [geofences, setGeofences] = useState([]);
  const [geofenceError, setGeofenceError] = useState("");

  // ----------------------------------------------
  // Validate current vehicle location
  // ----------------------------------------------

  const hasLocation =
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude)) &&
    Number(latitude) >= -90 &&
    Number(latitude) <= 90 &&
    Number(longitude) >= -180 &&
    Number(longitude) <= 180;

  const position = useMemo(() => {
    return hasLocation ? [Number(latitude), Number(longitude)] : null;
  }, [hasLocation, latitude, longitude]);

  // ----------------------------------------------
  // Historical GPS data
  // ----------------------------------------------

  // ----------------------------------------------
  // Selected map position
  // ----------------------------------------------

  const selectedPosition = useMemo(() => {
    if (
      selectedHistoryPoint?.vehicleId === vehicleId &&
      selectedHistoryPoint?.point
    ) {
      const lat = Number(selectedHistoryPoint.point.latitude);
      const lng = Number(selectedHistoryPoint.point.longitude);

      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return [lat, lng];
      }
    }

    return position;
  }, [selectedHistoryPoint, vehicleId, position]);

  // ----------------------------------------------
  // Geofence colors
  // ----------------------------------------------

  const GEOFENCE_COLORS = {
    delivery_zone: "#2563eb",
    restricted_zone: "#dc2626",
    toll_zone: "#d97706",
    customer_area: "#16a34a",
  };

  // ----------------------------------------------
  // Fetch geofences
  // ----------------------------------------------

  useEffect(() => {
    let cancelled = false;

    const fetchGeofences = async () => {
      try {
        const response = await usersApi.geofencesList();

        if (cancelled) return;

        const features = response?.data?.features || [];

        // Keep Bengaluru geofences on this map.
        const bangaloreFeatures = features.filter((feature) => {
          const ring = feature?.geometry?.coordinates?.[0];

          return (
            feature?.geometry?.type === "Polygon" &&
            Array.isArray(ring) &&
            ring.length >= 4 &&
            ring.every(
              ([lng, lat]) =>
                lng >= 77.4 && lng <= 77.8 && lat >= 12.8 && lat <= 13.1,
            )
          );
        });

        setGeofences(bangaloreFeatures);
        setGeofenceError("");
      } catch (error) {
        if (cancelled) return;

        console.error("Failed to fetch geofences:", error);
        setGeofenceError("Unable to load geofences");
      }
    };

    fetchGeofences();

    return () => {
      cancelled = true;
    };
  }, []);

  // ----------------------------------------------
  // Main JSX
  // ----------------------------------------------

  return (
    <div className="flex h-full min-h-[500px] w-full flex-col gap-3 overflow-hidden lg:flex-row">
      {/* ========================================
          MAP SECTION
      ======================================== */}

      <div className="relative min-h-[400px] min-w-0 flex-1 overflow-hidden rounded-lg">
        {/* History status */}
        <div className="absolute left-3 top-3 z-[1000] rounded-lg bg-white px-3 py-2 text-sm shadow">
          {historyLoading
            ? "Loading vehicle trail..."
            : historyError
              ? historyError
              : `GPS points: ${historyPoints?.length}`}
        </div>

        {/* Geofence error */}
        {geofenceError && (
          <div className="absolute right-3 top-3 z-[1000] rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">
            {geofenceError}
          </div>
        )}

        <MapContainer
          center={position || DEFAULT_CENTER}
          zoom={position ? 16 : 13}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* --------------------------------
              Map focus controller
          -------------------------------- */}

          <MapFocusController position={selectedPosition} />

          {/* --------------------------------
              Historical movement trail
          -------------------------------- */}

          {historyPoints?.length >= 2 && (
            <Polyline
              positions={historyPoints?.map((point) => [
                point.latitude,
                point.longitude,
              ])}
              pathOptions={{
                color: "#2563eb",
                weight: 5,
                opacity: 0.85,
              }}
            >
              <Popup>
                Historical vehicle movement
                <br />
                GPS points: {historyPoints?.length}
              </Popup>
            </Polyline>
          )}

          {/* --------------------------------
              Numbered historical GPS markers
          -------------------------------- */}

          {historyPoints?.map((point, index) => {
            const isStart = index === 0;
            const isLatest = index === historyPoints?.length - 1;

            const markerColor = isStart
              ? "#15803d"
              : isLatest
                ? "#ea580c"
                : "#2563eb";

            const isSelected =
              selectedHistoryPoint?.vehicleId === vehicleId &&
              selectedHistoryPoint?.point.pointNumber === point.pointNumber;

            return (
              <Marker
                key={`${point.timestamp}-${index}`}
                position={[point.latitude, point.longitude]}
                icon={createNumberedIcon(
                  point.pointNumber,
                  isSelected ? "#7c3aed" : markerColor,
                )}
                eventHandlers={{
                  click: () =>
                    onSelectHistoryPoint?.({
                      vehicleId,
                      point,
                    }),
                }}
              >
                <Popup>
                  <strong>GPS Point #{point.pointNumber}</strong>
                  <br />
                  {isStart && "Starting location"}
                  {isLatest && !isStart && "Latest historical location"}
                  {!isStart && !isLatest && "Intermediate location"}
                  <br />
                  Latitude: {point.latitude}
                  <br />
                  Longitude: {point.longitude}
                  <br />
                  Recorded at: {new Date(point.timestamp).toLocaleString()}
                </Popup>
              </Marker>
            );
          })}

          {/* --------------------------------
              Current vehicle location
          -------------------------------- */}

          {position && (
            <Marker position={position}>
              <Popup>
                <strong>{vehicleNumber || "Vehicle"}</strong>
                <br />
                Driver: {driverName || "Unknown"}
                <br />
                Latitude: {position[0]}
                <br />
                Longitude: {position[1]}
                {timestamp && (
                  <>
                    <br />
                    Time: {new Date(timestamp).toLocaleString()}
                  </>
                )}
              </Popup>
            </Marker>
          )}

          {/* --------------------------------
              Geofence polygons
          -------------------------------- */}

          {geofences.map((geofence) => {
            const ring = geofence.geometry.coordinates[0];

            // GeoJSON [longitude, latitude]
            // Leaflet [latitude, longitude]

            const polygonPositions = ring.map(([lng, lat]) => [lat, lng]);

            const category = geofence.properties.category;

            const isSelected =
              Number(geofence.properties.id) === Number(geofenceId);

            const color = GEOFENCE_COLORS[category] || "#64748b";

            return (
              <Polygon
                key={geofence.properties.id}
                positions={polygonPositions}
                pathOptions={{
                  color: isSelected ? "#facc15" : color,
                  weight: isSelected ? 5 : 2,
                  fillColor: color,
                  fillOpacity: isSelected ? 0.35 : 0.15,
                }}
              >
                <Popup>
                  <strong>{geofence.properties.name}</strong>
                  <br />
                  Category: {category}
                  <br />
                  Geofence ID: {geofence.properties.id}
                  <br />
                  {geofence.properties.description}
                </Popup>
              </Polygon>
            );
          })}
        </MapContainer>
      </div>

      {/* ========================================
          VEHICLE MOVEMENT HISTORY PANEL
      ======================================== */}
    </div>
  );
}
