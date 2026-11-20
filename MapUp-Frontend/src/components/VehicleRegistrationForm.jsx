import React, { useState } from 'react';

export default function VehicleRegistrationForm({ onVehicleRegistered }) {
  const [vehicleId, setVehicleId] = useState('');
  const [latitude, setLatitude] = useState('12.9716');
  const [longitude, setLongitude] = useState('77.5946');
  const [status, setStatus] = useState('normal');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';

    try {
      const response = await fetch(`${backendUrl}/api/vehicles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: vehicleId,
          latitude: parseFloat(latitude),
          longitude: parseFloat(longitude),
          status: status,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to register vehicle on backend');
      }

      const newVehicle = await response.json();
      if (onVehicleRegistered) {
        onVehicleRegistered(newVehicle);
      }
      
      // Reset form
      setVehicleId('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 bg-white rounded-lg shadow-md space-y-3">
      <h3 className="text-lg font-semibold text-slate-800">Register New Vehicle</h3>
      {error && <div className="text-red-600 text-sm">{error}</div>}
      
      <div>
        <label className="block text-sm font-medium text-slate-700">Vehicle ID</label>
        <input
          type="text"
          value={vehicleId}
          onChange={(e) => setVehicleId(e.target.value)}
          placeholder="e.g., TRUCK-1093"
          className="mt-1 block w-full rounded-md border-slate-300 shadow-sm border p-2 text-sm"
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">Latitude</label>
          <input
            type="number"
            step="any"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
            className="mt-1 block w-full rounded-md border-slate-300 shadow-sm border p-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Longitude</label>
          <input
            type="number"
            step="any"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            className="mt-1 block w-full rounded-md border-slate-300 shadow-sm border p-2 text-sm"
            required
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-emerald-600 text-white py-2 px-4 rounded-md hover:bg-emerald-700 transition font-medium text-sm disabled:opacity-50"
      >
        {loading ? 'Registering...' : 'Register Vehicle'}
      </button>
    </form>
  );
}