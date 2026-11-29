package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type ViolationHistoryResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  string      `json:"time_ns"`
}

func writeViolationHistoryResponse(
	w http.ResponseWriter,
	statusCode int,
	start time.Time,
	response ViolationHistoryResponse,
) {
	response.TimeNs = fmt.Sprintf(
		"%d",
		time.Since(start).Nanoseconds(),
	)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	_ = json.NewEncoder(w).Encode(response)
}

func HandleGetViolationHistory(dbPool *pgxpool.Pool) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodGet {
			writeViolationHistoryResponse(
				w,
				http.StatusMethodNotAllowed,
				start,
				ViolationHistoryResponse{
					Success: false,
					Error:   "Method not allowed",
				},
			)
			return
		}

		// Step 1: Read query parameters.
		vehicleID := strings.TrimSpace(r.URL.Query().Get("vehicle_id"))
		geofenceIDStr := strings.TrimSpace(r.URL.Query().Get("geofence_id"))
		startDateStr := strings.TrimSpace(r.URL.Query().Get("start_date"))
		endDateStr := strings.TrimSpace(r.URL.Query().Get("end_date"))
		limitStr := strings.TrimSpace(r.URL.Query().Get("limit"))

		// Step 2: Validate geofence ID.
		var geofenceID *int

		if geofenceIDStr != "" {
			id, err := strconv.Atoi(geofenceIDStr)

			if err != nil || id <= 0 {
				writeViolationHistoryResponse(
					w,
					http.StatusBadRequest,
					start,
					ViolationHistoryResponse{
						Success: false,
						Error:   "geofence_id must be a positive integer",
					},
				)
				return
			}

			geofenceID = &id
		}

		// Step 3: Validate start date.
		var startDate *time.Time

		if startDateStr != "" {
			parsed, err := time.Parse(time.RFC3339, startDateStr)

			if err != nil {
				writeViolationHistoryResponse(
					w,
					http.StatusBadRequest,
					start,
					ViolationHistoryResponse{
						Success: false,
						Error:   "start_date must be a valid RFC3339 timestamp",
					},
				)
				return
			}

			startDate = &parsed
		}

		// Step 4: Validate end date.
		var endDate *time.Time

		if endDateStr != "" {
			parsed, err := time.Parse(time.RFC3339, endDateStr)

			if err != nil {
				writeViolationHistoryResponse(
					w,
					http.StatusBadRequest,
					start,
					ViolationHistoryResponse{
						Success: false,
						Error:   "end_date must be a valid RFC3339 timestamp",
					},
				)
				return
			}

			endDate = &parsed
		}

		if startDate != nil && endDate != nil && endDate.Before(*startDate) {
			writeViolationHistoryResponse(
				w,
				http.StatusBadRequest,
				start,
				ViolationHistoryResponse{
					Success: false,
					Error:   "end_date must be after or equal to start_date",
				},
			)
			return
		}

		// Step 5: Validate limit.
		limit := 50

		if limitStr != "" {
			parsed, err := strconv.Atoi(limitStr)

			if err != nil || parsed <= 0 || parsed > 500 {
				writeViolationHistoryResponse(
					w,
					http.StatusBadRequest,
					start,
					ViolationHistoryResponse{
						Success: false,
						Error:   "limit must be between 1 and 500",
					},
				)
				return
			}

			limit = parsed
		}

		// Step 6: Retrieve violation history.
		rows, err := dbPool.Query(
			r.Context(),
			`SELECT
				ge.id,
				ge.event_type,
				ge.latitude,
				ge.longitude,
				ge.occurred_at,

				v.id,
				v.vehicle_number,
				COALESCE(v.driver_name, '') AS driver_name,

				g.id,
				g.name,
				g.category

			FROM geofence_events ge

			JOIN vehicles v
				ON v.id = ge.vehicle_id

			JOIN geofences g
				ON g.id = ge.geofence_id

			WHERE
				($1::varchar IS NULL OR ge.vehicle_id = $1)
				AND ($2::integer IS NULL OR ge.geofence_id = $2)
				AND ($3::timestamptz IS NULL OR ge.occurred_at >= $3)
				AND ($4::timestamptz IS NULL OR ge.occurred_at <= $4)

			ORDER BY ge.occurred_at DESC, ge.id DESC
			LIMIT $5`,
			nullableString(vehicleID),
			geofenceID,
			startDate,
			endDate,
			limit,
		)

		if err != nil {
			log.Printf("Violation history query failed: %v", err)

			writeViolationHistoryResponse(
				w,
				http.StatusInternalServerError,
				start,
				ViolationHistoryResponse{
					Success: false,
					Error:   "Failed to retrieve violation history",
				},
			)
			return
		}

		defer rows.Close()

		// Step 7: Prepare history records.
		history := make([]map[string]interface{}, 0)

		for rows.Next() {

			var (
				eventID       int64
				eventType     string
				latitude      float64
				longitude     float64
				occurredAt    time.Time
				vehicleID     string
				vehicleNumber string
				driverName    string
				geofenceID    int
				geofenceName  string
				category      string
			)

			err := rows.Scan(
				&eventID,
				&eventType,
				&latitude,
				&longitude,
				&occurredAt,
				&vehicleID,
				&vehicleNumber,
				&driverName,
				&geofenceID,
				&geofenceName,
				&category,
			)

			if err != nil {
				log.Printf("Violation history scan failed: %v", err)

				writeViolationHistoryResponse(
					w,
					http.StatusInternalServerError,
					start,
					ViolationHistoryResponse{
						Success: false,
						Error:   "Failed to read violation history",
					},
				)
				return
			}

			history = append(history, map[string]interface{}{
				"event_id":   eventID,
				"event_type": eventType,
				"timestamp":  occurredAt,

				"vehicle": map[string]interface{}{
					"vehicle_id":     vehicleID,
					"vehicle_number": vehicleNumber,
					"driver_name":    driverName,
				},

				"geofence": map[string]interface{}{
					"geofence_id":   geofenceID,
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
			log.Printf("Violation history rows error: %v", err)

			writeViolationHistoryResponse(
				w,
				http.StatusInternalServerError,
				start,
				ViolationHistoryResponse{
					Success: false,
					Error:   "Failed to read violation history",
				},
			)
			return
		}

		// Step 8: Return history.
		writeViolationHistoryResponse(
			w,
			http.StatusOK,
			start,
			ViolationHistoryResponse{
				Success: true,
				Data: map[string]interface{}{
					"count":   len(history),
					"history": history,
					"limit":   limit,
				},
			},
		)
	}
}

func HandleGetViolationVelocity(dbPool *pgxpool.Pool) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodGet {
			writeViolationHistoryResponse(
				w,
				http.StatusMethodNotAllowed,
				start,
				ViolationHistoryResponse{
					Success: false,
					Error:   "Method not allowed",
				},
			)
			return
		}

		// Step 1: Count events in the latest and previous 24 hours.
		var (
			latest24hCount   int64
			previous24hCount int64
		)

		err := dbPool.QueryRow(
			r.Context(),
			`SELECT
				COUNT(*) FILTER (
					WHERE occurred_at >= NOW() - INTERVAL '24 hours'
				) AS latest_24h_count,

				COUNT(*) FILTER (
					WHERE occurred_at >= NOW() - INTERVAL '48 hours'
					  AND occurred_at < NOW() - INTERVAL '24 hours'
				) AS previous_24h_count

			FROM geofence_events

			WHERE occurred_at >= NOW() - INTERVAL '48 hours'
			  AND occurred_at <= NOW()`,
		).Scan(
			&latest24hCount,
			&previous24hCount,
		)

		if err != nil {
			log.Printf("Violation velocity query failed: %v", err)

			writeViolationHistoryResponse(
				w,
				http.StatusInternalServerError,
				start,
				ViolationHistoryResponse{
					Success: false,
					Error:   "Failed to retrieve violation velocity",
				},
			)
			return
		}

		// Step 2: Return the aggregated counts.
		writeViolationHistoryResponse(
			w,
			http.StatusOK,
			start,
			ViolationHistoryResponse{
				Success: true,
				Data: map[string]interface{}{
					"latest_24h_count":   latest24hCount,
					"previous_24h_count": previous24hCount,
				},
			},
		)
	}
}

// Converts an optional vehicle ID into SQL NULL or a string.
func nullableString(value string) interface{} {
	if value == "" {
		return nil
	}

	return value
}
