package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type LocationAPIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  string      `json:"time_ns"`
}
type VehicleLocationPayload struct {
	VehicleID string    `json:"vehicle_id"`
	Latitude  float64   `json:"latitude"`
	Longitude float64   `json:"longitude"`
	Timestamp time.Time `json:"timestamp"`
}

func writeLocationResponse(
	w http.ResponseWriter,
	statusCode int,
	start time.Time,
	response LocationAPIResponse,
) {
	response.TimeNs = fmt.Sprintf("%d", time.Since(start).Nanoseconds())

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	_ = json.NewEncoder(w).Encode(response)
}

func validateVehicleLocation(req VehicleLocationPayload) error {

	if req.VehicleID == "" {
		return fmt.Errorf("vehicle_id is required")
	}

	if math.IsNaN(req.Latitude) || math.IsInf(req.Latitude, 0) ||
		req.Latitude < -90 || req.Latitude > 90 {
		return fmt.Errorf("latitude must be between -90 and 90")
	}

	if math.IsNaN(req.Longitude) || math.IsInf(req.Longitude, 0) ||
		req.Longitude < -180 || req.Longitude > 180 {
		return fmt.Errorf("longitude must be between -180 and 180")
	}

	if req.Timestamp.IsZero() {
		return fmt.Errorf("valid timestamp is required")
	}

	return nil
}

func HandleUpdateVehicleLocation(dbPool *pgxpool.Pool, alertHub *AlertHub) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodPost {
			writeLocationResponse(w, http.StatusMethodNotAllowed, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		var req VehicleLocationPayload

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeLocationResponse(w, http.StatusBadRequest, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Invalid request payload",
				})
			return
		}

		req.VehicleID = strings.TrimSpace(req.VehicleID)
		fmt.Println("Elapsed nanoseconds:", time.Since(start).Nanoseconds())
		if err := validateVehicleLocation(req); err != nil {
			writeLocationResponse(w, http.StatusBadRequest, start,
				LocationAPIResponse{
					Success: false,
					Error:   err.Error(),
				})
			return
		}
		tx, err := dbPool.Begin(r.Context())
		if err != nil {
			log.Printf("Transaction start failed: %v", err)

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to start database transaction",
				})
			return
		}

		defer tx.Rollback(r.Context())

		// Step 2: Lock the vehicle row and check whether it exists.
		var vehicleID string
		var vehicleNumber string
		var driverName string

		err = tx.QueryRow(
			r.Context(),
			`SELECT
				id,
				vehicle_number,
				COALESCE(driver_name, '')
			FROM vehicles
			WHERE id = $1
			FOR UPDATE`,
			req.VehicleID,
		).Scan(
			&vehicleID,
			&vehicleNumber,
			&driverName,
		)

		if err != nil {
			log.Printf("Vehicle lookup failed: %v", err)

			if errors.Is(err, pgx.ErrNoRows) {
				writeLocationResponse(w, http.StatusNotFound, start,
					LocationAPIResponse{
						Success: false,
						Error:   "Vehicle not found",
					})
				return
			}

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to retrieve vehicle",
				})
			return
		}

		// Step 3: Save GPS location history.
		_, err = tx.Exec(
			r.Context(),
			`INSERT INTO location_history (
				vehicle_id,
				latitude,
				longitude,
				location,
				recorded_at
			)
			VALUES (
				$1,
				$2,
				$3,
				ST_SetSRID(ST_MakePoint($3, $2), 4326),
				$4
			)`,
			vehicleID,
			req.Latitude,
			req.Longitude,
			req.Timestamp,
		)

		if err != nil {
			log.Printf("Location history insert failed: %v", err)

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to save vehicle location history",
				})
			return
		}

		// Step 4: Update vehicle's latest location.
		_, err = tx.Exec(
			r.Context(),
			`UPDATE vehicles
			SET latitude = $1,
				longitude = $2,
				updated_at = NOW()
			WHERE id = $3`,
			req.Latitude,
			req.Longitude,
			vehicleID,
		)

		if err != nil {
			log.Printf("Vehicle location update failed: %v", err)

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to update vehicle location",
				})
			return
		}

		// Step 5: Check the vehicle against every geofence.
		type GeofenceState struct {
			ID        int
			Name      string
			Category  string
			WasInside bool
			IsInside  bool
		}

		var geofenceStates []GeofenceState

		rows, err := tx.Query(
			r.Context(),
			`SELECT
				g.id,
				g.name,
				g.category,
				COALESCE(s.is_inside, false) AS was_inside,
				ST_Contains(
					g.polygon,
					ST_SetSRID(ST_MakePoint($1, $2), 4326)
				) AS is_inside
			FROM geofences g
			LEFT JOIN vehicle_geofence_state s
				ON s.geofence_id = g.id
				AND s.vehicle_id = $3
			ORDER BY g.id`,
			req.Longitude,
			req.Latitude,
			vehicleID,
		)

		if err != nil {
			log.Printf("Geofence query failed: %v", err)

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to check geofence locations",
				})
			return
		}

		// Collect results before executing more queries.
		for rows.Next() {
			var state GeofenceState

			if err := rows.Scan(
				&state.ID,
				&state.Name,
				&state.Category,
				&state.WasInside,
				&state.IsInside,
			); err != nil {
				log.Printf("Geofence row scan failed: %v", err)
				rows.Close()

				writeLocationResponse(w, http.StatusInternalServerError, start,
					LocationAPIResponse{
						Success: false,
						Error:   "Failed to read geofence information",
					})
				return
			}

			geofenceStates = append(geofenceStates, state)
		}

		if err := rows.Err(); err != nil {
			log.Printf("Geofence rows iteration failed: %v", err)
			rows.Close()

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to read geofence results",
				})
			return
		}

		rows.Close()

		// Step 6: Detect entry and exit transitions.
		detectedEvents := make([]map[string]interface{}, 0)
		generatedAlerts := make([]map[string]interface{}, 0)
		alertMessages := make([]AlertMessage, 0)
		for _, state := range geofenceStates {

			eventType := ""

			if !state.WasInside && state.IsInside {
				eventType = "entry"
			} else if state.WasInside && !state.IsInside {
				eventType = "exit"
			}

			// Create an event only when the state changes.
			if eventType != "" {

				// Step 6A: Save the geofence event.
				// _, err = tx.Exec(
				// 	r.Context(),
				// 	`INSERT INTO geofence_events (
				// 		vehicle_id,
				// 		geofence_id,
				// 		event_type,
				// 		latitude,
				// 		longitude,
				// 		occurred_at
				// 	)
				// 	VALUES ($1, $2, $3, $4, $5, $6)`,
				// 	vehicleID,
				// 	state.ID,
				// 	eventType,
				// 	req.Latitude,
				// 	req.Longitude,
				// 	req.Timestamp,
				// )
				var eventID int64

				err = tx.QueryRow(
					r.Context(),
					`INSERT INTO geofence_events (
							vehicle_id,
							geofence_id,
							event_type,
							latitude,
							longitude,
							occurred_at
						)
						VALUES ($1, $2, $3, $4, $5, $6)
						RETURNING id`,
					vehicleID,
					state.ID,
					eventType,
					req.Latitude,
					req.Longitude,
					req.Timestamp,
				).Scan(&eventID)

				if err != nil {
					log.Printf("Geofence event insert failed: %v", err)

					writeLocationResponse(w, http.StatusInternalServerError, start,
						LocationAPIResponse{
							Success: false,
							Error:   "Failed to save geofence event",
						})
					return
				}

				// Step 6B: Generate alerts from matching active rules.
				alertsBefore := len(generatedAlerts)

				alertRows, err := tx.Query(
					r.Context(),
					`INSERT INTO alerts (
						vehicle_id,
						geofence_id,
						alert_rule_id,
						event_type,
						latitude,
						longitude,
						created_at
					)
					SELECT
						    $1::varchar(255),
							$2::integer,
							ar.id,
							$3::varchar(10),
							$4::double precision,
							$5::double precision,
							NOW()
					FROM alert_rules ar
					WHERE ar.geofence_id = $2::integer
							AND ar.is_active = true
							AND (
								ar.vehicle_id IS NULL
								OR ar.vehicle_id = $1::varchar(255)
							)
							AND (
								ar.event_type = 'both'
								OR ar.event_type = $3::varchar(10)
							)
							RETURNING id::text, alert_rule_id::text`,
					vehicleID,
					state.ID,
					eventType,
					req.Latitude,
					req.Longitude,
				)

				if err != nil {
					log.Printf(
						"Failed to generate alerts. vehicle_id=%s geofence_id=%d event_type=%s error=%v",
						vehicleID,
						state.ID,
						eventType,
						err,
					)

					writeLocationResponse(w, http.StatusInternalServerError, start,
						LocationAPIResponse{
							Success: false,
							Error:   "Failed to generate alerts",
						})
					return
				}

				// Collect generated alerts.
				for alertRows.Next() {

					var alertID string
					var alertRuleID string

					if err := alertRows.Scan(&alertID, &alertRuleID); err != nil {
						log.Printf("Generated alert scan failed: %v", err)
						alertRows.Close()

						writeLocationResponse(w, http.StatusInternalServerError, start,
							LocationAPIResponse{
								Success: false,
								Error:   "Failed to read generated alerts",
							})
						return
					}

					generatedAlerts = append(generatedAlerts, map[string]interface{}{
						"alert_id":      alertID,
						"alert_rule_id": alertRuleID,
						"event_type":    eventType,
						"vehicle_id":    vehicleID,
						"geofence_id":   state.ID,
						"geofence_name": state.Name,
						"category":      state.Category,
						"latitude":      req.Latitude,
						"longitude":     req.Longitude,
						"timestamp":     req.Timestamp,
					})
				}

				if err := alertRows.Err(); err != nil {
					log.Printf("Generated alert rows error: %v", err)
					alertRows.Close()

					writeLocationResponse(w, http.StatusInternalServerError, start,
						LocationAPIResponse{
							Success: false,
							Error:   "Failed to retrieve generated alerts",
						})
					return
				}
				if len(generatedAlerts) > alertsBefore {
					var message AlertMessage

					message.EventID = eventID
					message.EventType = eventType
					message.Timestamp = req.Timestamp

					message.Vehicle.VehicleID = vehicleID
					message.Vehicle.VehicleNumber = vehicleNumber
					message.Vehicle.DriverName = driverName

					message.Geofence.GeofenceID = state.ID
					message.Geofence.GeofenceName = state.Name
					message.Geofence.Category = state.Category

					message.Location.Latitude = req.Latitude
					message.Location.Longitude = req.Longitude

					alertMessages = append(alertMessages, message)
				}

				alertRows.Close()

				// Add the detected event to the response.
				detectedEvents = append(detectedEvents, map[string]interface{}{
					"event_type":    eventType,
					"geofence_id":   state.ID,
					"geofence_name": state.Name,
					"category":      state.Category,
					"latitude":      req.Latitude,
					"longitude":     req.Longitude,
					"timestamp":     req.Timestamp,
				})
			}

			// Step 7: Save the latest inside/outside state.
			_, err = tx.Exec(
				r.Context(),
				`INSERT INTO vehicle_geofence_state (
					vehicle_id,
					geofence_id,
					is_inside,
					updated_at
				)
				VALUES ($1, $2, $3, NOW())
				ON CONFLICT (vehicle_id, geofence_id)
				DO UPDATE SET
					is_inside = EXCLUDED.is_inside,
					updated_at = NOW()`,
				vehicleID,
				state.ID,
				state.IsInside,
			)

			if err != nil {
				log.Printf("Geofence state update failed: %v", err)

				writeLocationResponse(w, http.StatusInternalServerError, start,
					LocationAPIResponse{
						Success: false,
						Error:   "Failed to update vehicle geofence state",
					})
				return
			}
		}

		// Step 8: Commit all database changes.
		if err := tx.Commit(r.Context()); err != nil {
			log.Printf("Location transaction commit failed: %v", err)

			writeLocationResponse(w, http.StatusInternalServerError, start,
				LocationAPIResponse{
					Success: false,
					Error:   "Failed to commit vehicle location",
				})
			return
		}

		// Step 8A: Broadcast committed alerts to WebSocket clients.
		for _, message := range alertMessages {
			payload, err := json.Marshal(message)
			if err != nil {
				log.Printf("Failed to encode WebSocket alert: %v", err)
				continue
			}

			alertHub.Broadcast(payload)
		}

		// Step 9: Return location, events and generated alerts.
		writeLocationResponse(w, http.StatusOK, start,
			LocationAPIResponse{
				Success: true,
				Data: map[string]interface{}{
					"vehicle_id": vehicleID,
					"latitude":   req.Latitude,
					"longitude":  req.Longitude,
					"timestamp":  req.Timestamp,
					"events":     detectedEvents,
					"alerts":     generatedAlerts,
					"message":    "Vehicle location saved successfully",
				},
			})
	}
}
func HandleGetVehicleLocationHistory(dbPool *pgxpool.Pool) http.HandlerFunc {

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
					Error:   "Only GET method is allowed",
				},
			)
			return
		}

		// Step 2: Get vehicle ID from URL.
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

		// Step 3: Verify that the vehicle exists.
		var vehicleNumber string

		err := dbPool.QueryRow(
			r.Context(),
			`SELECT vehicle_number
             FROM vehicles
             WHERE id = $1`,
			vehicleID,
		).Scan(&vehicleNumber)

		if err != nil {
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

		// Step 4: Fetch the latest 500 GPS records.
		// The outer query reverses them into chronological order.
		rows, err := dbPool.Query(
			r.Context(),
			`SELECT latitude, longitude, recorded_at
             FROM (
                 SELECT id, latitude, longitude, recorded_at
                 FROM location_history
                 WHERE vehicle_id = $1
                 ORDER BY recorded_at DESC, id DESC
                 LIMIT $2
             ) recent
             ORDER BY recorded_at ASC, id ASC`,
			vehicleID,
			500,
		)

		if err != nil {
			writeVehicleLocationGetResponse(
				w,
				http.StatusInternalServerError,
				start,
				VehicleLocationGetResponse{
					Success: false,
					Error:   "Failed to retrieve vehicle location history",
				},
			)
			return
		}

		defer rows.Close()

		// Step 5: Build history response.
		history := make([]map[string]interface{}, 0)

		for rows.Next() {

			var latitude float64
			var longitude float64
			var recordedAt time.Time

			err := rows.Scan(
				&latitude,
				&longitude,
				&recordedAt,
			)

			if err != nil {
				writeVehicleLocationGetResponse(
					w,
					http.StatusInternalServerError,
					start,
					VehicleLocationGetResponse{
						Success: false,
						Error:   "Failed to read vehicle location history",
					},
				)
				return
			}

			history = append(history, map[string]interface{}{
				"latitude":  latitude,
				"longitude": longitude,
				"timestamp": recordedAt,
			})
		}

		if err := rows.Err(); err != nil {
			writeVehicleLocationGetResponse(
				w,
				http.StatusInternalServerError,
				start,
				VehicleLocationGetResponse{
					Success: false,
					Error:   "Error while reading location history",
				},
			)
			return
		}

		// Step 6: Prepare response.
		data := map[string]interface{}{
			"vehicle": map[string]interface{}{
				"vehicle_id":     vehicleID,
				"vehicle_number": vehicleNumber,
			},
			"history": history,
			"count":   len(history),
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
