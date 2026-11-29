package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// API response structure
type VehicleLocationGetResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  string      `json:"time_ns"`
}

// Writes a JSON response with execution time.
func writeVehicleLocationGetResponse(
	w http.ResponseWriter,
	statusCode int,
	start time.Time,
	response VehicleLocationGetResponse,
) {
	response.TimeNs = fmt.Sprintf(
		"%d",
		time.Since(start).Nanoseconds(),
	)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	_ = json.NewEncoder(w).Encode(response)
}

// GET /vehicles/location/{vehicle_id}
func HandleGetVehicleLocation(dbPool *pgxpool.Pool) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		// Step 1: Validate HTTP method.
		if r.Method != http.MethodGet {
			writeVehicleLocationGetResponse(
				w,
				http.StatusMethodNotAllowed,
				start,
				VehicleLocationGetResponse{
					Success: false,
					Error:   "Method not allowed",
				},
			)
			return
		}

		// Step 2: Extract vehicle ID from URL.
		vehicleID := r.PathValue("vehicle_id")

		if vehicleID == "" {
			writeVehicleLocationGetResponse(
				w,
				http.StatusBadRequest,
				start,
				VehicleLocationGetResponse{
					Success: false,
					Error:   "vehicle_id is required",
				},
			)
			return
		}

		// Step 3: Retrieve vehicle details and latest GPS location.
		var (
			id            string
			vehicleNumber string
			driverName    string
			vehicleType   string
			latitude      *float64
			longitude     *float64
			recordedAt    *time.Time
		)

		err := dbPool.QueryRow(
			r.Context(),
			`SELECT
				v.id,
				v.vehicle_number,
				COALESCE(v.driver_name, ''),
				COALESCE(v.vehicle_type, ''),
				lh.latitude,
				lh.longitude,
				lh.recorded_at
			FROM vehicles v
			LEFT JOIN LATERAL (
				SELECT
					latitude,
					longitude,
					recorded_at
				FROM location_history
				WHERE vehicle_id = v.id
				ORDER BY recorded_at DESC, id DESC
				LIMIT 1
			) lh ON true
			WHERE v.id = $1`,
			vehicleID,
		).Scan(
			&id,
			&vehicleNumber,
			&driverName,
			&vehicleType,
			&latitude,
			&longitude,
			&recordedAt,
		)

		if err != nil {
			log.Printf("Vehicle location lookup failed: %v", err)

			writeVehicleLocationGetResponse(
				w,
				http.StatusNotFound,
				start,
				VehicleLocationGetResponse{
					Success: false,
					Error:   "Vehicle not found",
				},
			)
			return
		}

		// Step 4: Retrieve geofences where the vehicle is currently inside.
		type GeofenceInfo struct {
			GeofenceID   int    `json:"geofence_id"`
			GeofenceName string `json:"geofence_name"`
			Category     string `json:"category"`
		}

		geofences := make([]GeofenceInfo, 0)

		if latitude != nil && longitude != nil {

			rows, err := dbPool.Query(
				r.Context(),
				`SELECT
					g.id,
					g.name,
					g.category
				FROM vehicle_geofence_state s
				JOIN geofences g
					ON g.id = s.geofence_id
				WHERE s.vehicle_id = $1
					AND s.is_inside = true
				ORDER BY g.id`,
				vehicleID,
			)

			if err != nil {
				log.Printf("Geofence lookup failed: %v", err)

				writeVehicleLocationGetResponse(
					w,
					http.StatusInternalServerError,
					start,
					VehicleLocationGetResponse{
						Success: false,
						Error:   "Failed to retrieve vehicle geofences",
					},
				)
				return
			}

			for rows.Next() {
				var geofence GeofenceInfo

				if err := rows.Scan(
					&geofence.GeofenceID,
					&geofence.GeofenceName,
					&geofence.Category,
				); err != nil {
					rows.Close()

					log.Printf("Geofence scan failed: %v", err)

					writeVehicleLocationGetResponse(
						w,
						http.StatusInternalServerError,
						start,
						VehicleLocationGetResponse{
							Success: false,
							Error:   "Failed to read geofence information",
						},
					)
					return
				}

				geofences = append(geofences, geofence)
			}

			if err := rows.Err(); err != nil {
				rows.Close()

				log.Printf("Geofence rows error: %v", err)

				writeVehicleLocationGetResponse(
					w,
					http.StatusInternalServerError,
					start,
					VehicleLocationGetResponse{
						Success: false,
						Error:   "Failed to retrieve geofence results",
					},
				)
				return
			}

			rows.Close()
		}

		// Step 5: Prepare API response.
		data := map[string]interface{}{
			"vehicle": map[string]interface{}{
				"vehicle_id":     id,
				"vehicle_number": vehicleNumber,
				"driver_name":    driverName,
				"vehicle_type":   vehicleType,
			},
			"location": map[string]interface{}{
				"latitude":  latitude,
				"longitude": longitude,
				"timestamp": recordedAt,
			},
			"geofences": geofences,
		}

		writeVehicleLocationGetResponse(
			w,
			http.StatusOK,
			start,
			VehicleLocationGetResponse{
				Success: true,
				Data:    data,
			},
		)
	}
}
