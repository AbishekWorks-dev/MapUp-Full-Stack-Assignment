import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Polygon,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
//12.9748, 77.5796
const DEFAULT_CENTER = [12.9748, 77.5796];

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      const lat = Number(e.latlng.lat.toFixed(4));
      const lng = Number(e.latlng.lng.toFixed(4));
      onMapClick(lat, lng);
    },
  });
  return null;
}

function FitBoundsOnPoints({ drawnPoints }) {
  const map = useMap();

  useEffect(() => {
    if (drawnPoints.length >= 2) {
      map.fitBounds(drawnPoints, { padding: [36, 36], maxZoom: 15 });
    }
  }, [drawnPoints, map]);

  return null;
}

export default function PolygonMapCanvas({
  drawnPoints = [],
  isClosed = false,
  polyStatus = "Empty Canvas",
  activeZoneLabel = null,
  onMapClick,
}) {
  // console.log("drawnPoints",drawnPoints , "isClosed",isClosed)
  return (
    <div
      id="map-canvas"
      className="relative flex-1 w-full min-h-[400px] overflow-hidden"
    >
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={13}
        scrollWheelZoom={true}
        className="w-full h-full z-0 cursor-crosshair"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {onMapClick && <MapClickHandler onMapClick={onMapClick} />}
        <FitBoundsOnPoints drawnPoints={drawnPoints} />

        {drawnPoints.length > 0 && (
          <Polyline
            positions={drawnPoints}
            pathOptions={{
              color: "#0a2463",
              weight: 2.5,
              dashArray: "6, 4",
            }}
          />
        )}

        {isClosed && drawnPoints.length >= 4 && (
          <Polygon
            positions={drawnPoints}
            pathOptions={{
              color: "#006496",
              fillColor: "#006496",
              fillOpacity: 0.25,
              weight: 2.5,
            }}
          />
        )}

        {drawnPoints.map(([lat, lng], idx) => {
          const isFirst = idx === 0;
          return (
            <CircleMarker
              key={`${lat}-${lng}-${idx}`}
              center={[lat, lng]}
              radius={isFirst ? 7 : 5}
              pathOptions={{
                color: "#ffffff",
                weight: 2,
                fillColor: isFirst ? "#0a2463" : "#006496",
                fillOpacity: 1,
              }}
            />
          );
        })}
      </MapContainer>

      <div className="absolute inset-0 bg-primary-container/10 pointer-events-none z-[400]" />

      {/* Bottom HUD Overlays */}
      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-space-sm pointer-events-none z-[500]">
        <div className="px-space-md py-space-sm rounded-xl bg-surface/90 backdrop-blur-md shadow-md flex items-center gap-space-md pointer-events-auto">
          <div>
            <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase">
              Vertices
            </span>
            <span
              id="hud-vertex-count"
              className="font-headline-sm text-headline-sm text-primary"
            >
              {drawnPoints.length}
            </span>
          </div>
          <div className="h-6 w-px bg-outline-variant/40" />
          <div>
            <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase">
              Status
            </span>
            <span
              id="hud-poly-status"
              className="font-label-md text-label-md text-on-surface"
            >
              {polyStatus}
            </span>
          </div>
        </div>

        {activeZoneLabel && (
          <div
            id="hud-active-zone"
            className="px-space-md py-space-sm rounded-xl bg-primary-container/90 backdrop-blur-md text-on-primary shadow-md"
          >
            <span className="block font-label-sm text-label-sm text-primary-fixed uppercase">
              Inspecting Zone
            </span>
            <span id="hud-zone-name" className="font-title-md text-title-md">
              {activeZoneLabel}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
