function VehicleTracking({
  vehicleId,
  vehicleNumber,
  driverName,
  latitude,
  longitude,
  timestamp,

  // GPS history
  historyPoints = [],
  historyLoading = false,
  historyError = "",

  // Selection shared with the map
  selectedHistoryPoint,
  onSelectHistoryPoint,
  vehicleList,
  isRedirect,
  setTrackedVehicleId,
}) {
  const hasLocation =
    latitude != null &&
    longitude != null &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude));

  const formattedTimestamp = timestamp
    ? new Date(timestamp).toLocaleString()
    : "No GPS update available";

  const formatCoordinate = (value) => Number(value).toFixed(6);

  const driverNameV = vehicleList?.find((a) => a?.vehicle_id === vehicleId)?.driverName;
  return (
    <section className="rounded-xl border border-outline-variant bg-surface p-5 shadow-sm min-h-[725px]">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-on-surface">
            Vehicle Tracking
          </h2>
          <p className="text-sm text-on-surface-variant">
            Selected vehicle information
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            hasLocation
              ? "bg-green-100 text-green-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {hasLocation ? "Location available" : "No location"}
        </span>
      </div>

      <div className="space-y-4">
        {!isRedirect && (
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
                // onChange={(e) => }
                  onChange={(e) => setTrackedVehicleId(e.target.value)}
                className="w-full bg-surface-container-low text-on-surface font-body-md text-body-md rounded-lg px-space-md py-2.5 appearance-none focus:outline-none focus:bg-surface-container-high transition-colors"
              >
                {vehicleList?.map((vehicle) => (
                  <option key={vehicle.vehicle_id} value={vehicle.vehicle_id}>
                    {`${vehicle.vehicle_number} - ${vehicle.driverName}`}
                  </option>
                ))}
              </select>
              <span className="material-symbols-outlined absolute right-3 top-2.5 pointer-events-none text-on-surface-variant text-[20px]">
                expand_more
              </span>
            </div>
          </div>
        )}

        <div>
          <p className="text-xs text-on-surface-variant">Vehicle Number</p>
          <p className="font-semibold text-on-surface">
            {vehicleNumber ||     "--"}
          </p>
        </div>

        <div>
          <p className="text-xs text-on-surface-variant">Driver Name</p>
          <p className="font-medium text-on-surface">{driverName || driverNameV || "--"}</p>
        </div>

        <div>
          <p className="text-xs text-on-surface-variant">Vehicle ID</p>
          <p className="break-all text-sm text-on-surface">
            {vehicleId || "--"}
          </p>
        </div>

        <div className="border-t border-outline-variant pt-4">
          <h3 className="mb-3 text-sm font-semibold text-on-surface">
            Latest GPS Location
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-surface-container p-3">
              <p className="text-xs text-on-surface-variant">Latitude</p>
              <p className="font-medium text-on-surface">
                {hasLocation ? formatCoordinate(latitude) : "--"}
              </p>
            </div>

            <div className="rounded-lg bg-surface-container p-3">
              <p className="text-xs text-on-surface-variant">Longitude</p>
              <p className="font-medium text-on-surface">
                {hasLocation ? formatCoordinate(longitude) : "--"}
              </p>
            </div>
          </div>
        </div>

        <div>
          <p className="text-xs text-on-surface-variant">Last GPS Update</p>
          <p className="text-sm text-on-surface">{formattedTimestamp}</p>
        </div>
      </div>
      {/* GPS Movement History */}
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-800">
            GPS Movement History
          </h3>

          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
            {historyPoints.length} points
          </span>
        </div>

        {historyLoading && (
          <p className="text-sm text-gray-500">Loading GPS history...</p>
        )}

        {!historyLoading && historyError && (
          <p className="text-sm text-red-600">{historyError}</p>
        )}

        {!historyLoading && !historyError && historyPoints.length === 0 && (
          <p className="text-sm text-gray-500">
            No GPS history available for this vehicle.
          </p>
        )}

        {!historyLoading && historyPoints.length > 0 && (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-2 custom-scrollbar">
            {historyPoints.map((point) => {
              const isSelected =
                selectedHistoryPoint?.vehicleId === vehicleId &&
                selectedHistoryPoint?.point?.pointNumber === point.pointNumber;

              return (
                <button
                  key={`${point.pointNumber}-${point.timestamp}`}
                  type="button"
                  onClick={() =>
                    onSelectHistoryPoint?.({
                      vehicleId,
                      point,
                    })
                  }
                  className={`cursor-pointer  w-full rounded-lg border p-3 text-left transition ${
                    isSelected
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-800">
                      GPS Point #{point.pointNumber}
                    </span>

                    {isSelected && (
                      <span className="text-xs font-medium text-blue-600">
                        Selected
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs text-gray-500">
                    Latitude: {Number(point.latitude).toFixed(6)}
                  </p>

                  <p className="text-xs text-gray-500">
                    Longitude: {Number(point.longitude).toFixed(6)}
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    {point.timestamp
                      ? new Date(point.timestamp).toLocaleString()
                      : "Timestamp unavailable"}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default VehicleTracking;
