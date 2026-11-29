package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// type ConfigureAlertPayload struct {
// 	GeofenceID int     `json:"geofence_id"`
// 	VehicleID  *string `json:"vehicle_id"`
// 	EventType  string  `json:"event_type"`
// }

type ConfigureAlertPayload struct {
	GeofenceID int     `json:"geofence_id"`
	VehicleID  *string `json:"vehicle_id"`
	EventType  string  `json:"event_type"`
}

type AlertAPIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  string      `json:"time_ns"`
}

func writeAlertResponse(
	w http.ResponseWriter,
	statusCode int,
	start time.Time,
	response AlertAPIResponse,
) {
	response.TimeNs = fmt.Sprintf("%d", time.Since(start).Nanoseconds())

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	_ = json.NewEncoder(w).Encode(response)
	// w.Header().Set("Content-Type", "application/json")
	// w.WriteHeader(http.StatusOK)

	// response := map[string]interface{}{
	// 	"alerts":  rules,
	// 	"time_ns": fmt.Sprintf("%d", time.Since(start).Nanoseconds()),
	// }

	// _ = json.NewEncoder(w).Encode(response)
}

func HandleConfigureAlert(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodPost {
			writeAlertResponse(w, http.StatusMethodNotAllowed, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		// Step 1: Decode request.
		var req ConfigureAlertPayload

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeAlertResponse(w, http.StatusBadRequest, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Invalid request payload",
				})
			return
		}

		// Step 2: Validate geofence ID.
		if req.GeofenceID <= 0 {
			writeAlertResponse(w, http.StatusBadRequest, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Valid geofence_id is required",
				})
			return
		}

		// Step 3: Validate event type.
		req.EventType = strings.ToLower(strings.TrimSpace(req.EventType))

		if req.EventType != "entry" &&
			req.EventType != "exit" &&
			req.EventType != "both" {

			writeAlertResponse(w, http.StatusBadRequest, start,
				AlertAPIResponse{
					Success: false,
					Error:   "event_type must be entry, exit or both",
				})
			return
		}

		// Step 4: Validate optional vehicle ID.
		// nil means the rule applies to ALL vehicles.
		if req.VehicleID != nil {

			trimmedID := strings.TrimSpace(*req.VehicleID)

			if trimmedID == "" {
				writeAlertResponse(w, http.StatusBadRequest, start,
					AlertAPIResponse{
						Success: false,
						Error:   "vehicle_id cannot be empty",
					})
				return
			}

			// Validate UUID format.
			parsedID, err := uuid.Parse(trimmedID)

			if err != nil {
				writeAlertResponse(w, http.StatusBadRequest, start,
					AlertAPIResponse{
						Success: false,
						Error:   "vehicle_id must be a valid UUID",
					})
				return
			}

			normalizedID := parsedID.String()
			req.VehicleID = &normalizedID
		}

		// Step 5: Check whether geofence exists.
		var geofenceID int

		err := dbPool.QueryRow(
			r.Context(),
			`SELECT id FROM geofences WHERE id = $1`,
			req.GeofenceID,
		).Scan(&geofenceID)

		if err != nil {

			if err == pgx.ErrNoRows {
				writeAlertResponse(w, http.StatusNotFound, start,
					AlertAPIResponse{
						Success: false,
						Error:   "Geofence not found",
					})
				return
			}

			log.Printf("Geofence verification failed: %v", err)

			writeAlertResponse(w, http.StatusInternalServerError, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Failed to verify geofence",
				})
			return
		}

		// Step 6: If vehicle ID is provided, verify vehicle.
		// If nil, skip verification because this rule applies to ALL vehicles.
		if req.VehicleID != nil {

			var vehicleID string

			err := dbPool.QueryRow(
				r.Context(),
				`SELECT id FROM vehicles WHERE id = $1`,
				*req.VehicleID,
			).Scan(&vehicleID)

			if err != nil {

				if err == pgx.ErrNoRows {
					writeAlertResponse(w, http.StatusNotFound, start,
						AlertAPIResponse{
							Success: false,
							Error:   "Vehicle not found",
						})
					return
				}

				log.Printf("Vehicle verification failed: %v", err)

				writeAlertResponse(w, http.StatusInternalServerError, start,
					AlertAPIResponse{
						Success: false,
						Error:   "Failed to verify vehicle",
					})
				return
			}
		}

		// Step 7: Save alert configuration.
		var ruleID string
		var createdAt time.Time

		err = dbPool.QueryRow(
			r.Context(),
			`INSERT INTO alert_rules (
				geofence_id,
				vehicle_id,
				event_type,
				is_active,
				created_at,
				updated_at
			)
			VALUES ($1, $2, $3, true, NOW(), NOW())
			RETURNING id::text, created_at`,
			req.GeofenceID,
			req.VehicleID,
			req.EventType,
		).Scan(&ruleID, &createdAt)

		if err != nil {

			log.Printf("Alert configuration insert failed: %v", err)

			writeAlertResponse(w, http.StatusInternalServerError, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Failed to save alert configuration",
				})
			return
		}

		// Step 8: Return success.
		vehicleScope := "specific_vehicle"

		if req.VehicleID == nil {
			vehicleScope = "all_vehicles"
		}

		writeAlertResponse(w, http.StatusCreated, start,
			AlertAPIResponse{
				Success: true,
				Data: map[string]interface{}{
					"rule_id":       ruleID,
					"geofence_id":   req.GeofenceID,
					"vehicle_id":    req.VehicleID,
					"vehicle_scope": vehicleScope,
					"event_type":    req.EventType,
					"is_active":     true,
					"created_at":    createdAt,
					"message":       "Alert configuration created successfully",
				},
			})
	}
}

func HandleGetAlerts(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodGet {
			writeAlertResponse(w, http.StatusMethodNotAllowed, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		// Step 1: Read optional query parameters.
		geofenceID := 0
		geofenceParam := strings.TrimSpace(r.URL.Query().Get("geofence_id"))

		if geofenceParam != "" {
			parsedID, err := strconv.Atoi(geofenceParam)

			if err != nil || parsedID <= 0 {
				writeAlertResponse(w, http.StatusBadRequest, start,
					AlertAPIResponse{
						Success: false,
						Error:   "geofence_id must be a positive integer",
					})
				return
			}

			geofenceID = parsedID
		}

		vehicleID := strings.TrimSpace(r.URL.Query().Get("vehicle_id"))

		// Step 2: Query generated alerts.
		rows, err := dbPool.Query(
			r.Context(),
			`SELECT
				a.id::text,
				a.vehicle_id,
				v.vehicle_number,
				v.driver_name,
				a.geofence_id,
				g.name,
				g.category,
				a.event_type,
				a.latitude,
				a.longitude,
				a.created_at
			FROM alerts a
			JOIN vehicles v ON v.id = a.vehicle_id
			JOIN geofences g ON g.id = a.geofence_id
			WHERE ($1 = 0 OR a.geofence_id = $1)
				AND ($2 = '' OR a.vehicle_id = $2)
			ORDER BY a.created_at DESC`,
			geofenceID,
			vehicleID,
		)

		if err != nil {
			writeAlertResponse(w, http.StatusInternalServerError, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Failed to retrieve alerts",
				})
			return
		}

		defer rows.Close()

		// Step 3: Collect alert records.
		alerts := make([]map[string]interface{}, 0)

		for rows.Next() {

			var (
				alertID         string
				alertVehicleID  string
				vehicleNumber   string
				driverName      string
				alertGeofenceID int
				geofenceName    string
				category        string
				eventType       string
				latitude        float64
				longitude       float64
				createdAt       time.Time
			)

			err := rows.Scan(
				&alertID,
				&alertVehicleID,
				&vehicleNumber,
				&driverName,
				&alertGeofenceID,
				&geofenceName,
				&category,
				&eventType,
				&latitude,
				&longitude,
				&createdAt,
			)

			if err != nil {
				writeAlertResponse(w, http.StatusInternalServerError, start,
					AlertAPIResponse{
						Success: false,
						Error:   "Failed to read alert records",
					})
				return
			}

			alerts = append(alerts, map[string]interface{}{
				"alert_id":   alertID,
				"event_type": eventType,
				"created_at": createdAt,
				"vehicle": map[string]interface{}{
					"vehicle_id":     alertVehicleID,
					"vehicle_number": vehicleNumber,
					"driver_name":    driverName,
				},
				"geofence": map[string]interface{}{
					"geofence_id":   alertGeofenceID,
					"geofence_name": geofenceName,
					"category":      category,
				},
				"location": map[string]interface{}{
					"latitude":  latitude,
					"longitude": longitude,
				},
			})
		}

		if err := rows.Err(); err != nil {
			writeAlertResponse(w, http.StatusInternalServerError, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Failed to retrieve alert records",
				})
			return
		}

		// Step 4: Return alerts.
		writeAlertResponse(w, http.StatusOK, start,
			AlertAPIResponse{
				Success: true,
				Data: map[string]interface{}{
					"count":  len(alerts),
					"alerts": alerts,
				},
			})
	}
}

func HandleGetAlertRules(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		// Step 1: Validate HTTP method.
		if r.Method != http.MethodGet {
			writeAlertResponse(w, http.StatusMethodNotAllowed, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		// Step 2: Retrieve configured alert rules.

		// Step 2: Read optional query parameters.
		geofenceID := r.URL.Query().Get("geofence_id")
		vehicleIDFilter := r.URL.Query().Get("vehicle_id")
		// rows, err := dbPool.Query(
		// 	r.Context(),
		// 	`SELECT
		// 		ar.id::text,
		// 		ar.geofence_id,
		// 		g.name,
		// 		ar.vehicle_id,
		// 		v.vehicle_number,
		// 		v.driver_name,
		// 		ar.event_type,
		// 		ar.is_active,
		// 		ar.created_at
		// 	FROM alert_rules ar
		// 	JOIN geofences g ON g.id = ar.geofence_id
		// 	LEFT JOIN vehicles v ON v.id = ar.vehicle_id
		// 	ORDER BY ar.created_at DESC`,
		// )
		// Retrieve configured alert rules with optional filters.
		rows, err := dbPool.Query(
			r.Context(),
			`SELECT
        ar.id::text,
        ar.geofence_id,
        g.name,
        ar.vehicle_id,
        v.vehicle_number,
        v.driver_name,
        ar.event_type,
        ar.is_active,
        ar.created_at
    FROM alert_rules ar
    JOIN geofences g ON g.id = ar.geofence_id
    LEFT JOIN vehicles v ON v.id = ar.vehicle_id
    WHERE
        ($1 = '' OR ar.geofence_id = $1::integer)
        AND
        ($2 = '' OR ar.vehicle_id = $2)
    ORDER BY ar.created_at DESC`,
			geofenceID,
			vehicleIDFilter,
		)

		if err != nil {
			writeAlertResponse(w, http.StatusInternalServerError, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Failed to retrieve alert rules",
				})
			return
		}

		defer rows.Close()

		// Step 3: Collect configured rules.
		rules := make([]map[string]interface{}, 0)

		for rows.Next() {

			var (
				ruleID        string
				geofenceID    int
				geofenceName  string
				vehicleID     *string
				vehicleNumber *string
				driverName    *string
				eventType     string
				isActive      bool
				createdAt     time.Time
			)

			err := rows.Scan(
				&ruleID,
				&geofenceID,
				&geofenceName,
				&vehicleID,
				&vehicleNumber,
				&driverName,
				&eventType,
				&isActive,
				&createdAt,
			)

			if err != nil {
				writeAlertResponse(w, http.StatusInternalServerError, start,
					AlertAPIResponse{
						Success: false,
						Error:   "Failed to read alert rule records",
					})
				return
			}

			// Step 4: Prepare vehicle details.
			var vehicleIDValue interface{}
			var vehicleNumberValue interface{}

			if vehicleID != nil {
				vehicleIDValue = *vehicleID
				vehicleNumberValue = *vehicleNumber
			}

			// Step 5: Add rule to response.
			// rules = append(rules, map[string]interface{}{
			// 	"rule_id": ruleID,
			// 	"geofence": map[string]interface{}{
			// 		"geofence_id":   geofenceID,
			// 		"geofence_name": geofenceName,
			// 	},
			// 	"vehicle":    vehicle,
			// 	"event_type": eventType,
			// 	"is_active":  isActive,
			// 	"created_at": createdAt,
			// })
			status := "inactive"
			if isActive {
				status = "active"
			}

			rules = append(rules, map[string]interface{}{
				"alert_id":      ruleID,
				"geofence_id":   geofenceID,
				"geofence_name": geofenceName,
				// "vehicle_id":     vehicleID,
				// "vehicle_number": vehicleNumber,
				"event_type":     eventType,
				"status":         status,
				"vehicle_id":     vehicleIDValue,
				"vehicle_number": vehicleNumberValue,
				"created_at":     createdAt,
			})
		}

		if err := rows.Err(); err != nil {
			writeAlertResponse(w, http.StatusInternalServerError, start,
				AlertAPIResponse{
					Success: false,
					Error:   "Failed to retrieve alert rule records",
				})
			return
		}

		// Step 6: Return configured rules.
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)

		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"alerts":  rules,
			"time_ns": fmt.Sprintf("%d", time.Since(start).Nanoseconds()),
		})
	}
}
