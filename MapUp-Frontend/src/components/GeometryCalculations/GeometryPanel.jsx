import * as turf from "@turf/turf";

export function GeometryPanel({ polygonPoints }) {
  const vertexCount = polygonPoints.length;

  // Calculate Area and Perimeter using Turf.js when we have at least 3 points
  let areaText = "—";
  let perimeterText = "—";

  if (vertexCount >= 3) {
    try {
      // Turf expects closed polygon coordinates: first and last coordinate must match
      const closedCoords = [...polygonPoints, polygonPoints[0]];

      // Convert [lat, lng] to Turf's expected GeoJSON [lng, lat] format
      const turfCoords = closedCoords.map((pt) => [pt[1], pt[0]]);

      const polygonGeoJSON = turf.polygon([turfCoords]);

      // Calculate area in square meters (or convert to hectares/sq km if large)
      const rawArea = turf.area(polygonGeoJSON);
      areaText =
        rawArea > 10000
          ? `${(rawArea / 1000000).toFixed(2)} km²`
          : `${rawArea.toFixed(0)} m²`;

      // Calculate perimeter/length in meters or kilometers
      const rawPerimeter = turf.length(polygonGeoJSON, { units: "meters" });
      perimeterText =
        rawPerimeter > 1000
          ? `${(rawPerimeter / 1000).toFixed(2)} km`
          : `${rawPerimeter.toFixed(0)} m`;
    } catch (err) {
      console.error("Error calculating geometry:", err);
    }
  }

  // Determine status badge style/text
  const isReady = vertexCount >= 3;

  return (
    <section className="gm-metrics-card">
      <div className="gm-metrics-heading">
        <span>Geometry calculations</span>
        <b className={isReady ? "valid" : "pending"}>
          {isReady ? "VALID SHAPE" : "AWAITING POINTS"}
        </b>
      </div>
      <div className="gm-metrics-grid">
        <div>
          <small>VERTICES</small>
          <strong>{vertexCount}</strong>
          <em>points</em>
        </div>
        <div>
          <small>AREA</small>
          <strong>{areaText}</strong>
          <em>surface</em>
        </div>
        <div>
          <small>PERIMETER</small>
          <strong>{perimeterText}</strong>
          <em>boundary</em>
        </div>
      </div>
      <p className="gm-coordinate-hint">
        Assignment minimum: 3 distinct vertices plus the closing coordinate.
      </p>
    </section>
  );

  // return (
  //   <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-slate-200 shadow-lg w-full max-w-xl">
  //     {/* Header */}
  //     <div className="flex justify-between items-center mb-4">
  //       <h3 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">
  //         Geometry Calculations
  //       </h3>
  //       <span className={`text-xs font-bold px-2 py-0.5 rounded ${
  //         isReady ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
  //       }`}>
  //         {isReady ? 'ACTIVE POLYGON' : 'AWAITING POINTS'}
  //       </span>
  //     </div>

  //     {/* Metrics Grid */}
  //     <div className="grid grid-cols-3 gap-3">
  //       {/* Vertices */}
  //       <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 text-center">
  //         <div className="text-xs text-slate-400 uppercase mb-1">Vertices</div>
  //         <div className="text-xl font-bold text-slate-100">{vertexCount}</div>
  //         <div className="text-[10px] text-slate-500 mt-0.5">points</div>
  //       </div>

  //       {/* Area */}
  //       <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 text-center">
  //         <div className="text-xs text-slate-400 uppercase mb-1">Area</div>
  //         <div className="text-xl font-bold text-slate-100">{areaText}</div>
  //         <div className="text-[10px] text-slate-500 mt-0.5">surface</div>
  //       </div>

  //       {/* Perimeter */}
  //       <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 text-center">
  //         <div className="text-xs text-slate-400 uppercase mb-1">Perimeter</div>
  //         <div className="text-xl font-bold text-slate-100">{perimeterText}</div>
  //         <div className="text-[10px] text-slate-500 mt-0.5">boundary</div>
  //       </div>
  //     </div>

  //     {/* Footer instruction matching your UI design */}
  //     <div className="text-[11px] text-slate-400 mt-3 text-center">
  //       Assignment minimum: 3 distinct vertices plus the closing coordinate.
  //     </div>
  //   </div>
  // );
}
