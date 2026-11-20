import { useEffect, useState } from 'react';

export function useGeofenceWebSocket(onAlertReceived) {
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Connect to your Go backend WebSocket endpoint
    const ws = new WebSocket(import.meta.env.VITE_WS_URL || 'ws://localhost:8080/ws');

    ws.onopen = () => {
      console.log('WebSocket connected to Go backend');
      setIsConnected(true);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        // Handle incoming real-time breach alert
        if (data.type === 'GEOFENCE_BREACH') {
          onAlertReceived(data);
        }
      } catch (err) {
        console.error('Failed to parse WS message:', err);
      }
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setIsConnected(false);
    };

    return () => {
      ws.close();
    };
  }, [onAlertReceived]);

  return { isConnected };
}