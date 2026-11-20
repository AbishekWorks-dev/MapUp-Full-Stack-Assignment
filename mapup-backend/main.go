package main

import (
	"context"
	"log"
	"net/http"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
)

// docker exec -it mapup-postgres psql -U mapup_user -d mapup_db
// ALTER USER mapup_user WITH PASSWORD 'MapUpLocal_2026!
func main() {
	// 1. Get database URL from environment or fallback to local postgres
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		databaseURL = "postgres://mapup_user:MapUpLocal_2026!@localhost:5432/mapup_db?sslmode=disable"
	}

	// 2. Initialize pgxpool connection
	ctx := context.Background()
	dbPool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		log.Fatalf("Unable to connect to database: %v\n", err)
	}
	defer dbPool.Close()

	if err := dbPool.Ping(ctx); err != nil {
		log.Fatalf("Database ping failed: %v\n", err)
	}
	log.Println("Successfully connected to PostgreSQL/PostGIS database!")

	// 3. Start WebSocket Hub background routine
	hub := NewHub()
	go hub.Run()
	go StartVehicleSimulator(hub)
	// 4. Create router / multiplexer
	mux := http.NewServeMux()
	handler := CORSMiddleware(mux)
	// 5. Register WebSocket & Simulation Routes
	mux.HandleFunc("/health", healthHandler)
	mux.HandleFunc("/ws", ServeWs(hub))
	mux.HandleFunc("/api/simulate/start", StartSimulationHandler(hub))

	// 6. Register Database-backed Handlers from handlers.go
	// mux.HandleFunc("/api/geofences", func(w http.ResponseWriter, r *http.Request) {
	// 	switch r.Method {
	// 	case http.MethodGet:
	// 		HandleGetGeofences(dbPool)(w, r)
	// 	case http.MethodPost:
	// 		HandleCreateGeofence(dbPool)(w, r)
	// 	default:
	// 		w.WriteHeader(http.StatusMethodNotAllowed)
	// 	}
	// })
	mux.HandleFunc("GET /api/geofences", HandleGetGeofences(dbPool))
	mux.HandleFunc("POST /api/geofences", HandleCreateGeofence(dbPool))
	// mux.HandleFunc("/api/vehicles", GetVehiclesHandler)
	mux.HandleFunc("GET /api/vehicles", GetVehiclesHandler(dbPool))

	// Your other routes remain unchanged:
	mux.HandleFunc("POST /api/vehicles/upsert", HandleUpsertVehicle(dbPool))
	mux.HandleFunc("POST /api/vehicles/check", HandleCheckVehiclePosition(dbPool))
	mux.HandleFunc("POST /api/vehicles/batch", HandleBatchVehiclePings(dbPool))
	http.ListenAndServe(":8080", handler)

	// 7. Apply CORS Middleware globally
	handlerWithCORS := EnableCORS(mux)

	// 8. Start Server
	port := ":8080"
	log.Printf("Go Backend server started and listening on port %s...", port)
	if err := http.ListenAndServe(port, handlerWithCORS); err != nil {
		log.Fatalf("Server failed to start: %v\n", err)
	}
}
