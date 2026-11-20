import  { useEffect, useState } from 'react';

export default function useLiveTelemetry() {
  const [vehicles, setVehicles] = useState([]);
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    // Connect to your Go WebSocket endpoint
    const ws = new WebSocket("ws://localhost:8080/ws");

    ws.onopen = () => {
      console.log("Connected to live telemetry WebSocket");
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        
        // Assuming message format: { type: "telemetry" | "alert", data: [...] }
        if (message.type === "telemetry") {
          setVehicles(message.data);
        } else if (message.type === "alert") {
          setAlerts(prev => [message.data, ...prev].slice(0, 50)); // Keep last 50 alerts
        }
      } catch (err) {
        console.error("Failed to parse WebSocket message:", err);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
    };

    return () => {
      ws.close();
    };
  }, []);

  return { vehicles, alerts };
}