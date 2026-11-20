const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

// Fetch all geofences
export async function getGeofences() {
  const response = await fetch(`${API_URL}/api/geofences`);
  if (!response.ok) throw new Error('Failed to fetch geofences');
  return response.json();
}

// Create a new geofence
export async function createGeofence(geofenceData) {
  const response = await fetch(`${API_URL}/api/geofences`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(geofenceData),
  });
  if (!response.ok) throw new Error('Failed to create geofence');
  return response.json();
}
export async function healthCheck(){
 const response = await fetch(`${API_URL}/health`);
  if (!response.ok) throw new Error('The server is temporarily down. Please wait a moment and try again later.');
  return response.json();
}

