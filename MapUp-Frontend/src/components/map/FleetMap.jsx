import { MapContainer, TileLayer, Marker, Popup, Polygon } from "react-leaflet";

import "leaflet/dist/leaflet.css";
import "./FleetMap.scss";
import MapClickHandler from "./MapClickHandler";
import {  useState } from "react";

const geofenceBoundary = [
  [13.082, 80.27],
  [13.082, 80.272],
  [13.084, 80.272],
  [13.084, 80.27],
  [13.082, 80.27],
];

function FleetMap() {
const [warehousePosition, setWarehousePosition] = useState([
  13.0827,
  80.2707
]);  

console.log("look", warehousePosition);
//   useEffect(() => {
//     setWarehousePosition([13.0827, 80.2707]);
//   }, []);

  return (
    warehousePosition && (
      <MapContainer
        center={warehousePosition}
        zoom={20}
        scrollWheelZoom={true}
        className="fleet-map"
      >
        {/* Actual map background */}
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler
          onLocationSelect={(position) => {
                     console.log(
                "Selected:",

                position,
              );
            if (position) {
              const [latitude, longitude] = position;
              setWarehousePosition([latitude, longitude]);
     
            }
          }}
        />

        {/* Warehouse marker */}
        <Marker position={warehousePosition}>
          <Popup>Chennai Central Warehouse</Popup>
        </Marker>

        {/* Warehouse geofence boundary */}
        <Polygon
          positions={geofenceBoundary}
          pathOptions={{
            color: "blue",
            fillColor: "blue",
            fillOpacity: 0.2,
          }}
        >
          <Popup>Chennai Warehouse Geofencetest</Popup>
        </Polygon>
      </MapContainer>
    )
  );
}

export default FleetMap;
