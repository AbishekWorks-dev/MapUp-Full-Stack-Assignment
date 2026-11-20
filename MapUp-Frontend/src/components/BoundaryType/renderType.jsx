import { Polygon , Circle , Polyline , CircleMarker} from "react-leaflet";

export function RenderPolygon({ positions }) {
  return (
    <Polygon
      positions={positions}
      pathOptions={{
        color: "#10b981",
        weight: 3,
        opacity: 0.95,
        fillColor: "#10b981",
        fillOpacity: 0.18,
      }}
    />
  );
}
export function RenderCircle({ zone }) {
  return zone?.center?.latitude && zone?.center?.longitude && (
    <Circle
      center={[zone?.center?.latitude, zone?.center?.longitude]}
      radius={zone.radiusMeters}
      pathOptions={{ 
        color: '#3b82f6',       // Border color (Blue)
        fillColor: '#93c5fd',   // Fill color
        fillOpacity: 0.3 
      }}
    />
  );
}
// export function RenderCorridor({ zone, data }) {
//   // 1. Determine which points to use (live drawing data vs saved DB zone)
//   const rawPoints =  zone?.coordinates;

//   if (!rawPoints || rawPoints.length === 0) return null;

//   // 2. Flip [lng, lat] to Leaflet's required [lat, lng] format
//   const positions = rawPoints.map(coord => [coord[1], coord[0]]);
//   //  console.log("sampleCorridor 2", positions)
//    //coordinates[3][1]
//    console.log("positions",positions ," with array" , [])
//   return positions[0][0] && data && (
//     <Polyline
//       positions={positions}
//       pathOptions={{ 
//         color: '#f97316',       // Corridor color (Orange)
//         weight: 18,             // Thick weight simulates the corridor path width
//         opacity: 0.6,
//         lineCap: 'round',
//         lineJoin: 'round'
//       }}
//     />
//   );
// }


export function RenderCorridorDrawing({ corridorPoints }) {
  // If no points, render nothing
  if (!corridorPoints || corridorPoints.length === 0) return null;
   
  return (
    <>
      {/* 1. If there is exactly 1 point, show a marker */}
      {corridorPoints.length === 1 && (
        <CircleMarker
          center={[corridorPoints[0][0], corridorPoints[0][1]]} // [lat, lng]
          radius={6}
          pathOptions={{ color: '#f97316', fillColor: '#ffffff', fillOpacity: 1 }}
        />
      )}

      {/* 2. If there are 2 or  more points, draw the polyline corridor */}
      {corridorPoints.length >= 2 && (
        <Polyline
          positions={corridorPoints.map(coord => [coord[0], coord[1]])} // [lat, lng] for Leaflet
          pathOptions={{ 
            color: '#f97316', 
            weight: 18, 
            opacity: 0.7,
            lineCap: 'round',
            lineJoin: 'round'
          }}
        />
      )}
    </>
  );
}