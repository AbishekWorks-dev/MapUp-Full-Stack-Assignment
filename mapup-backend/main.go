package main

import (
	"log"
	"net/http"
)

func main() {

	// 1. Connect to PostgreSQL using our shared connection function
	dbPool, err := ConnectDBPool()
	if err != nil {
		log.Fatalf("Database connection failed: %v", err)
	}
	defer dbPool.Close()

	log.Println("Successfully connected to PostgreSQL/PostGIS database!")

	// 2. Initialize WebSocket Hub
	hub := NewHub()
	go hub.Run()
	alertHub := NewAlertHub()
	go alertHub.Run()

	// 3. Create HTTP router
	mux := http.NewServeMux()

	// 4. Health check
	mux.HandleFunc("/health", healthHandler)

	// 5. WebSocket and simulation routes
	mux.HandleFunc("/ws", ServeWs(hub))
	mux.HandleFunc("/api/simulate/start", StartSimulationHandler(hub))

	// new Geofence alert notifications
	mux.HandleFunc("/ws/alerts", ServeAlertWs(alertHub))

	// 6. Geofence routes
	mux.HandleFunc("GET /geofences", HandleGetGeofences(dbPool))
	mux.HandleFunc("POST /geofences", HandleCreateGeofence(dbPool))

	// 7. Vehicle routes
	mux.HandleFunc("POST /vehicles", HandleRegisterVehicle(dbPool))
	mux.HandleFunc("GET /vehicles", GetVehiclesHandler(dbPool))
	mux.HandleFunc("POST /vehicles/location", HandleUpdateVehicleLocation(dbPool, alertHub))

	mux.HandleFunc("GET /api/vehicles", GetVehiclesHandler(dbPool))
	mux.HandleFunc("POST /api/vehicles/upsert", HandleUpsertVehicle(dbPool))
	mux.HandleFunc("POST /api/vehicles/check", HandleCheckVehiclePosition(dbPool))
	mux.HandleFunc("POST /api/vehicles/batch", HandleBatchVehiclePings(dbPool))

	//alert
	mux.HandleFunc("POST /alerts/configure", HandleConfigureAlert(dbPool))
	// Assignment endpoint: configured alert rules
	mux.HandleFunc("GET /alerts", HandleGetAlertRules(dbPool))

	// Keep the existing rules endpoint
	mux.HandleFunc("GET /alerts/rules", HandleGetAlertRules(dbPool))

	// Generated alert history for the frontend
	mux.HandleFunc("GET /alerts/history", HandleGetAlerts(dbPool))
	// mux.HandleFunc("GET /alerts", HandleGetAlerts(dbPool))
	// mux.HandleFunc("GET /alerts/rules", HandleGetAlertRules(dbPool))
	// mux.HandleFunc("GET /alerts/history", HandleGetAlerts(dbPool))
	// location
	mux.HandleFunc(
		"GET /vehicles/location/{vehicle_id}",
		HandleGetVehicleLocation(dbPool),
	)
	mux.HandleFunc("GET /vehicles/location/{vehicle_id}/history", HandleGetVehicleLocationHistory(dbPool))

	mux.HandleFunc(
		"GET /violations/history",
		HandleGetViolationHistory(dbPool),
	)
	mux.HandleFunc(
		"GET /violations/velocity",
		HandleGetViolationVelocity(dbPool),
	)
	// 8. Apply one CORS middleware
	handler := CORSMiddleware(mux)

	// 9. Start HTTP server
	server := &http.Server{
		Addr:    ":8080",
		Handler: handler,
	}

	log.Println("Go backend started on port 8080")

	if err := server.ListenAndServe(); err != nil {
		log.Printf("HTTP server stopped: %v", err)
	}
}
