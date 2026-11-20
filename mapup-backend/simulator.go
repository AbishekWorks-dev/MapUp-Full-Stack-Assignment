package main

import (
	"encoding/json"
	"time"
)

type TelemetryMessage struct {
	Type     string  `json:"type"`
	DeviceID string  `json:"deviceId"`
	Lat      float64 `json:"lat"`
	Lng      float64 `json:"lng"`
	Speed    float64 `json:"speed"`
	Message  string  `json:"message,omitempty"`
}

type RouteStep struct {
	lat   float64
	lng   float64
	speed float64
}

// StartVehicleSimulator simulates vehicle movement and checks PostGIS geofences
func StartVehicleSimulator(hub *Hub) {
	// Define a mock route (or load from your data source)
	mockRoute := []RouteStep{
		{lat: 12.9716, lng: 77.5946, speed: 45.0},
		{lat: 12.9720, lng: 77.5950, speed: 48.2},
		{lat: 12.9730, lng: 77.5960, speed: 50.1},
	}

	go func() {
		ticker := time.NewTicker(2 * time.Second)
		defer ticker.Stop()

		for {
			for _, step := range mockRoute {
				<-ticker.C

				// Check spatial intersection in PostGIS
				isBreach := checkPostGISGeofenceIntersection(step.lng, step.lat)

				msgType := "LOCATION_UPDATE"
				alertMsg := ""
				status := "active"
				if isBreach {
					msgType = "GEOFENCE_BREACH"
					alertMsg = "Warning: TRUCK-1092 crossed geofence boundary!"
					status = "breached"
				}

				payload := TelemetryMessage{
					Type:     msgType,
					DeviceID: "TRUCK-1092",
					Lat:      step.lat,
					Lng:      step.lng,
					Speed:    step.speed,
					Message:  alertMsg,
				}

				// 1. Update in-memory vehicle state for REST endpoint (/api/vehicles)
				hub.UpdateVehicle(Vehicle{
					ID:        "TRUCK-1092",
					Latitude:  step.lat,
					Longitude: step.lng,
					Status:    status,
				})

				// 2. Broadcast telemetry over WebSocket to React frontend
				data, err := json.Marshal(payload)
				if err == nil {
					hub.broadcast <- data
				}
			}
		}
	}()
}

// Dummy placeholder for your PostGIS check if not defined yet
func checkPostGISGeofenceIntersection(lng, lat float64) bool {
	// TODO: Replace with your actual PostGIS ST_Contains query
	return false
}
