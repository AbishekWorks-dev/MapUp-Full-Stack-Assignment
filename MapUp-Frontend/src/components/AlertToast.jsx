export const AlertToastContent = ({ payload, closeToast, onTrackOnMap }) => {
  // Notification type:
  // success | info | warning | critical | error

  const type = payload?.type || "info";

  const isGeofenceEvent =
    payload?.event_type === "entry" || payload?.event_type === "exit";

  const isRestricted = payload?.geofence?.category === "restricted_zone";

  const isExit = payload?.event_type === "exit";

  const styles = {
    success: {
      badge: "SUCCESS",
      className: "success",
      title: payload?.title || "Operation completed",
      description: payload?.message || "Your operation was successful.",
    },
    info: {
      badge: "INFORMATION",
      className: "info",
      title: payload?.title || "Information",
      description: payload?.message || "Here's an update for you.",
    },
    warning: {
      badge: "WARNING",
      className: "warning",
      title: payload?.title || "Warning",
      description: payload?.message || "Please review this event.",
    },
    critical: {
      badge: "CRITICAL ALERT",
      className: "critical",
      title: payload?.title || "Critical alert",
      description: payload?.message || "Immediate attention may be required.",
    },
    error: {
      badge: "ERROR",
      className: "critical",
      title: payload?.title || "Operation failed",
      description: payload?.message || "Something went wrong.",
    },
  };

  // Restricted-zone events always get critical styling.
  const notification = isRestricted
    ? styles.critical
    : styles[type] || styles.info;

  // Build a meaningful message for geofence events.
  const description = isGeofenceEvent
    ? `${isExit ? "Exited" : "Entered"} ${
        payload?.geofence?.geofence_name || "a geofence"
      }`
    : notification.description;

  const timestamp = payload?.timestamp
    ? new Date(payload.timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

  const hasLocation =
    Number.isFinite(payload?.location?.latitude) &&
    Number.isFinite(payload?.location?.longitude);

  const canTrack =
    isGeofenceEvent && payload?.vehicle?.vehicle_id && hasLocation;
  return (
    <div className="geofleet-toast-content">
      <div className="geofleet-toast-header">
        <span className={`geofleet-toast-badge ${notification.className}`}>
          {isRestricted && isGeofenceEvent
            ? "● RESTRICTED BREACH"
            : notification.badge}
        </span>

        <span className="geofleet-toast-time">{timestamp}</span>
      </div>

      <div className="geofleet-toast-title">{notification.title}</div>

      <div className="geofleet-toast-desc">{description}</div>

      {payload?.vehicle && (
        <div className="geofleet-toast-meta">
          <span>
            🚚 {payload.vehicle.vehicle_number || "Unknown vehicle"}
            {payload.vehicle.driver_name
              ? ` (${payload.vehicle.driver_name})`
              : ""}
          </span>
        </div>
      )}

      {payload?.geofence && (
        <div className="geofleet-toast-meta">
          <span>
            📍 {payload.geofence.geofence_name || "Geofence"}
            {payload.geofence.category ? ` · ${payload.geofence.category}` : ""}
          </span>
        </div>
      )}

      {hasLocation && (
        <div className="geofleet-toast-meta">
          <span>
            Coordinates: {payload.location.latitude.toFixed(4)},{" "}
            {payload.location.longitude.toFixed(4)}
          </span>
        </div>
      )}

      <div className="geofleet-toast-actions">
        {canTrack && onTrackOnMap && (
          <button
            type="button"
            className="geofleet-toast-btn-primary"
            onClick={() => {
              onTrackOnMap(payload);
              closeToast?.();
            }}
          >
            Track on Map
          </button>
        )}

        <button
          type="button"
          className="geofleet-toast-btn-secondary"
          onClick={() => closeToast?.()}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
};
