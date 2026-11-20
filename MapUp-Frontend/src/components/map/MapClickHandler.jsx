import { useMapEvents } from "react-leaflet";

function MapClickHandler({ onLocationSelect }) {
  useMapEvents({
    click(event) {
      const { lat, lng } = event.latlng;

      onLocationSelect([lat, lng]);
    }
  });

  return null;
}

export default MapClickHandler;