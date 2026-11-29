package main

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Coordinate represents [latitude, longitude] as specified in the assignment brief[cite: 2]
type Coordinate [2]float64

type CreateGeofenceRequest struct {
	Name     string       `json:"name"`
	Category string       `json:"category"`
	Boundary []Coordinate `json:"boundary"`
}

type ResponseWrapper struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  int64       `json:"time_ns"` // Required by evaluation[cite: 2]
}
type UpdateVehicleRequest struct {
	ID        string  `json:"id"`        // e.g., license plate like 'TN01AB1234'
	Latitude  float64 `json:"latitude"`  // Current latitude
	Longitude float64 `json:"longitude"` // Current longitude
}

var allowedCategories = map[string]bool{
	"restricted": true,
	"warehouse":  true,
	"delivery":   true,
	"zone":       true,
}

type VehiclePing struct {
	ID        string  `json:"id"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

type BatchPingRequest struct {
	Pings []VehiclePing `json:"pings"`
}
type GeofenceRequest struct {
	Name        string      `json:"name"`
	Category    string      `json:"category"`    // e.g., "restricted", "delivery", "depot"
	ShapeType   string      `json:"shape_type"`  // "polygon", "circle", "corridor"
	Coordinates interface{} `json:"coordinates"` // Can be parsed dynamically based on ShapeType
	Radius      float64     `json:"radius"`      // Used for circles and corridor widths
}

func healthHandler(w http.ResponseWriter, r *http.Request) {

	start := time.Now()

	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)

		json.NewEncoder(w).Encode(map[string]interface{}{
			"error":   "method not allowed",
			"time_ns": time.Since(start).Nanoseconds(),
		})
		return
	}

	response := map[string]interface{}{
		"status":  "UP",
		"message": "MapUp Backend is running!",
		"time_ns": time.Since(start).Nanoseconds(),
	}

	json.NewEncoder(w).Encode(response)
}

// HandleCreateGeofence handles POST /geofences
// func HandleCreateGeofence(db *pgxpool.Pool) http.HandlerFunc {
// 	return func(w http.ResponseWriter, r *http.Request) {
// 		start := time.Now()
// 		w.Header().Set("Content-Type", "application/json")

// 		if r.Method != http.MethodPost {
// 			w.WriteHeader(http.StatusMethodNotAllowed)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Method not allowed",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		var req CreateGeofenceRequest
// 		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Invalid request body payload",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// --- 1. Strict Validation (Prep Guide requirement) ---
// 		if req.Name == "" {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Geofence name is required",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		if !allowedCategories[req.Category] {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Invalid category. Allowed: restricted, warehouse, delivery, zone",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// Must have at least 4 points[cite: 2]
// 		if len(req.Boundary) < 4 {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Invalid polygon: must contain at least 4 points",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// Must be a closed polygon (first point equals last point)[cite: 2]
// 		first := req.Boundary[0]
// 		last := req.Boundary[len(req.Boundary)-1]
// 		if first[0] != last[0] || first[1] != last[1] {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Invalid polygon: first and last coordinates must match (closed polygon)",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// Validate coordinate ranges (Latitude: -90 to 90, Longitude: -180 to 180)[cite: 2]
// 		for _, pt := range req.Boundary {
// 			lat, lng := pt[0], pt[1]
// 			if lat < -90 || lat > 90 || lng < -180 || lng > 180 {
// 				w.WriteHeader(http.StatusBadRequest)
// 				json.NewEncoder(w).Encode(ResponseWrapper{
// 					Success: false,
// 					Error:   fmt.Sprintf("Invalid coordinate range for [%f, %f]", lat, lng),
// 					TimeNs:  time.Since(start).Nanoseconds(),
// 				})
// 				return
// 			}
// 		}

// 		// --- 2. Format for PostGIS ---
// 		// Warning from guide: Brief uses [lat, lng], but PostGIS uses [lng, lat]!
// 		wkt := "POLYGON(("
// 		for i, pt := range req.Boundary {
// 			lat, lng := pt[0], pt[1]
// 			wkt += fmt.Sprintf("%f %f", lng, lat) // PostGIS expects Longitude first, then Latitude
// 			if i < len(req.Boundary)-1 {
// 				wkt += ", "
// 			}
// 		}
// 		wkt += "))"

// 		// --- 3. Insert into Database ---
// 		var geofenceID int
// 		query := `
// 			INSERT INTO geofences (name, category, boundary)
// 			VALUES ($1, $2, ST_GeomFromText($3, 4326))
// 			RETURNING id;
// 		`
// 		err := db.QueryRow(context.Background(), query, req.Name, req.Category, wkt).Scan(&geofenceID)
// 		if err != nil {
// 			w.WriteHeader(http.StatusInternalServerError)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Database insert failed: " + err.Error(),
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// --- 4. Success Response ---
// 		w.WriteHeader(http.StatusCreated)
// 		json.NewEncoder(w).Encode(ResponseWrapper{
// 			Success: true,
// 			Data: map[string]interface{}{
// 				"id":       geofenceID,
// 				"name":     req.Name,
// 				"category": req.Category,
// 			},
// 			TimeNs: time.Since(start).Nanoseconds(),
// 		})
// 	}
// }

// HandleUpsertVehicle handles registering or updating a vehicle's position
// func HandleUpsertVehicle(db *pgxpool.Pool) http.HandlerFunc {
// 	return func(w http.ResponseWriter, r *http.Request) {
// 		start := time.Now()
// 		w.Header().Set("Content-Type", "application/json")

// 		if r.Method != http.MethodPost {
// 			w.WriteHeader(http.StatusMethodNotAllowed)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Method not allowed",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		var req UpdateVehicleRequest
// 		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Invalid request payload",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// Basic validation
// 		if req.ID == "" {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Vehicle ID is required",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		if req.Latitude < -90 || req.Latitude > 90 || req.Longitude < -180 || req.Longitude > 180 {
// 			w.WriteHeader(http.StatusBadRequest)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Invalid coordinate ranges",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// Upsert into vehicles table (Insert or update if ID already exists)
// 		query := `
// 			INSERT INTO vehicles (id, latest_latitude, latest_longitude, last_updated_at)
// 			VALUES ($1, $2, $3, NOW())
// 			ON CONFLICT (id)
// 			DO UPDATE SET
// 				latest_latitude = EXCLUDED.latest_latitude,
// 				latest_longitude = EXCLUDED.latest_longitude,
// 				last_updated_at = NOW();
// 		`

// 		_, err := db.Exec(context.Background(), query, req.ID, req.Latitude, req.Longitude)
// 		if err != nil {
// 			w.WriteHeader(http.StatusInternalServerError)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Database update failed: " + err.Error(),
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

//			w.WriteHeader(http.StatusOK)
//			json.NewEncoder(w).Encode(ResponseWrapper{
//				Success: true,
//				Data: map[string]interface{}{
//					"id":        req.ID,
//					"latitude":  req.Latitude,
//					"longitude": req.Longitude,
//					"status":    "location updated successfully",
//				},
//				TimeNs: time.Since(start).Nanoseconds(),
//			})
//		}
//	}

func HandleUpsertVehicle(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")

		var v Vehicle
		if err := json.NewDecoder(r.Body).Decode(&v); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		query := `
			INSERT INTO vehicles (id, latitude, longitude, status, updated_at)
			VALUES ($1, $2, $3, $4, NOW())
			ON CONFLICT (id) 
			DO UPDATE SET 
				latitude = EXCLUDED.latitude,
				longitude = EXCLUDED.longitude,
				status = EXCLUDED.status,
				updated_at = NOW()
		`

		// pgxpool requires a context as the first argument
		_, err := dbPool.Exec(context.Background(), query, v.ID, v.Latitude, v.Longitude, v.Status)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(v)
	}
}

// HandleCheckVehiclePosition handles GET /vehicles/{id}/check or a POST query check
func HandleCheckVehiclePosition(db *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		w.Header().Set("Content-Type", "application/json")

		vehicleID := r.URL.Query().Get("id")
		if vehicleID == "" {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(ResponseWrapper{
				Success: false,
				Error:   "Vehicle ID query parameter is required (e.g., /vehicles/check?id=TN01AB1234)",
				TimeNs:  time.Since(start).Nanoseconds(),
			})
			return
		}

		// Query PostGIS to find which geofences contain this vehicle's latest coordinates
		query := `
			SELECT g.id, g.name, g.category 
			FROM geofences g
			JOIN vehicles v ON v.id = $1
			WHERE ST_Contains(g.boundary, ST_SetSRID(ST_MakePoint(v.latest_longitude, v.latest_latitude), 4326));
		`

		rows, err := db.Query(context.Background(), query, vehicleID)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(ResponseWrapper{
				Success: false,
				Error:   "Spatial query failed: " + err.Error(),
				TimeNs:  time.Since(start).Nanoseconds(),
			})
			return
		}
		defer rows.Close()

		type MatchedGeofence struct {
			ID       int    `json:"id"`
			Name     string `json:"name"`
			Category string `json:"category"`
		}

		var matchedZones []MatchedGeofence
		for rows.Next() {
			var g MatchedGeofence
			if err := rows.Scan(&g.ID, &g.Name, &g.Category); err != nil {
				continue
			}
			matchedZones = append(matchedZones, g)
		}

		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(ResponseWrapper{
			Success: true,
			Data: map[string]interface{}{
				"vehicle_id":      vehicleID,
				"contained_zones": matchedZones,
				"is_inside_zone":  len(matchedZones) > 0,
			},
			TimeNs: time.Since(start).Nanoseconds(),
		})
	}
}

// HandleBatchVehiclePings processes multiple vehicle updates concurrently
func HandleBatchVehiclePings(db *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			json.NewEncoder(w).Encode(ResponseWrapper{
				Success: false,
				Error:   "Method not allowed",
				TimeNs:  time.Since(start).Nanoseconds(),
			})
			return
		}

		var req BatchPingRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.Pings) == 0 {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(ResponseWrapper{
				Success: false,
				Error:   "Invalid payload or empty pings array",
				TimeNs:  time.Since(start).Nanoseconds(),
			})
			return
		}

		// Channels for work distribution and results collection
		jobs := make(chan VehiclePing, len(req.Pings))
		results := make(chan error, len(req.Pings))

		// Spin up a worker pool (e.g., 5 concurrent workers to control DB load)
		numWorkers := 5
		var wg sync.WaitGroup

		for i := 0; i < numWorkers; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				for ping := range jobs {
					query := `
						INSERT INTO vehicles (id, latest_latitude, latest_longitude, last_updated_at)
						VALUES ($1, $2, $3, NOW())
						ON CONFLICT (id) 
						DO UPDATE SET 
							latest_latitude = EXCLUDED.latest_latitude,
							latest_longitude = EXCLUDED.latest_longitude,
							last_updated_at = NOW();
					`
					// Each worker borrows a connection safely from pgxpool
					_, err := db.Exec(context.Background(), query, ping.ID, ping.Latitude, ping.Longitude)
					results <- err
				}
			}()
		}

		// Feed jobs into the channel
		for _, ping := range req.Pings {
			jobs <- ping
		}
		close(jobs)

		// Wait for all workers to finish and close results channel
		wg.Wait()
		close(results)

		// Check for any errors during processing
		var errorCount int
		for err := range results {
			if err != nil {
				errorCount++
			}
		}

		success := errorCount == 0
		statusCode := http.StatusOK
		if errorCount == len(req.Pings) {
			statusCode = http.StatusInternalServerError
		}

		w.WriteHeader(statusCode)
		json.NewEncoder(w).Encode(ResponseWrapper{
			Success: success,
			Data: map[string]interface{}{
				"total_pings":   len(req.Pings),
				"failed_pings":  errorCount,
				"success_pings": len(req.Pings) - errorCount,
			},
			TimeNs: time.Since(start).Nanoseconds(),
		})
	}
}

// HandleGetGeofences handles GET /geofences to retrieve all geofences
// func HandleGetGeofences(db *pgxpool.Pool) http.HandlerFunc {
// 	return func(w http.ResponseWriter, r *http.Request) {
// 		start := time.Now()
// 		w.Header().Set("Content-Type", "application/json")

// 		if r.Method != http.MethodGet {
// 			w.WriteHeader(http.StatusMethodNotAllowed)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Method not allowed",
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}

// 		// Query geofences and export boundary as WKT (Well-Known Text)
// 		query := `SELECT id, name, category, ST_AsText(boundary), created_at FROM geofences ORDER BY id DESC;`

// 		rows, err := db.Query(context.Background(), query)
// 		if err != nil {
// 			w.WriteHeader(http.StatusInternalServerError)
// 			json.NewEncoder(w).Encode(ResponseWrapper{
// 				Success: false,
// 				Error:   "Database query failed: " + err.Error(),
// 				TimeNs:  time.Since(start).Nanoseconds(),
// 			})
// 			return
// 		}
// 		defer rows.Close()

// 		type GeofenceResponse struct {
// 			ID        int          `json:"id"`
// 			Name      string       `json:"name"`
// 			Category  string       `json:"category"`
// 			Boundary  []Coordinate `json:"boundary"`
// 			CreatedAt string       `json:"created_at"`
// 		}

// 		var geofences []GeofenceResponse

// 		for rows.Next() {
// 			var g GeofenceResponse
// 			var wkt string
// 			var createdAt time.Time

// 			if err := rows.Scan(&g.ID, &g.Name, &g.Category, &wkt, &createdAt); err != nil {
// 				continue
// 			}

// 			g.CreatedAt = createdAt.Format(time.RFC3339)
// 			// Note: A robust production app would parse the WKT string back into
// 			// [lat, lng] coordinates here, or store/return GeoJSON directly.

// 			geofences = append(geofences, g)
// 		}

//			w.WriteHeader(http.StatusOK)
//			json.NewEncoder(w).Encode(ResponseWrapper{
//				Success: true,
//				Data:    geofences,
//				TimeNs:  time.Since(start).Nanoseconds(),
//			})
//		}
//	}

func GetVehiclesHandler(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodGet {
			writeVehicleResponse(w, http.StatusMethodNotAllowed, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		query := `
			SELECT
				id,
				vehicle_number,
				driver_name,
				vehicle_type,
				phone,
				status,
				latitude,
				longitude,
				created_at,
				updated_at
			FROM vehicles
			ORDER BY created_at DESC
		`

		rows, err := dbPool.Query(r.Context(), query)
		if err != nil {
			writeVehicleResponse(w, http.StatusInternalServerError, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "Unable to retrieve vehicles",
				})
			return
		}
		defer rows.Close()

		vehicles := make([]map[string]interface{}, 0)

		for rows.Next() {
			var (
				id            string
				vehicleNumber string
				driverName    string
				vehicleType   string
				phone         string
				status        string
				latitude      *float64
				longitude     *float64
				createdAt     time.Time
				updatedAt     time.Time
			)

			err := rows.Scan(
				&id,
				&vehicleNumber,
				&driverName,
				&vehicleType,
				&phone,
				&status,
				&latitude,
				&longitude,
				&createdAt,
				&updatedAt,
			)

			if err != nil {
				writeVehicleResponse(w, http.StatusInternalServerError, start,
					VehicleAPIResponse{
						Success: false,
						Error:   "Unable to read vehicle records",
					})
				return
			}

			vehicles = append(vehicles, map[string]interface{}{
				"id":             id,
				"vehicle_number": vehicleNumber,
				"driver_name":    driverName,
				"vehicle_type":   vehicleType,
				"phone":          phone,
				"status":         status,
				"latitude":       latitude,
				"longitude":      longitude,
				"created_at":     createdAt,
				"updated_at":     updatedAt,
			})
		}

		if err := rows.Err(); err != nil {
			writeVehicleResponse(w, http.StatusInternalServerError, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "Error while reading vehicle records",
				})
			return
		}

		writeVehicleResponse(w, http.StatusOK, start,
			VehicleAPIResponse{
				Success: true,
				Data: map[string]interface{}{
					"vehicles": vehicles,
					"count":    len(vehicles),
				},
			})
	}
}

func StartSimulationHandler(hub *Hub) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		// Start your background simulator routine
		go StartVehicleSimulator(hub)

		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"message": "Vehicle simulation started successfully!"}`))
	}
}

func VehiclesHandler(hub *Hub) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		switch r.Method {
		case http.MethodGet:
			// Return all active vehicles
			vehicles := hub.GetActiveVehicles()
			json.NewEncoder(w).Encode(vehicles)

		case http.MethodPost:
			// Register or update a vehicle
			var v Vehicle
			err := json.NewDecoder(r.Body).Decode(&v)
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}

			// Update hub memory (and broadcast update)
			hub.UpdateVehicle(v)

			w.WriteHeader(http.StatusCreated)
			json.NewEncoder(w).Encode(v)

		default:
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		}
	}
}
