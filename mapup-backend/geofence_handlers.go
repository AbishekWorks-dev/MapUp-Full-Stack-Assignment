package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Allowed geofence categories from the assignment.
var geofenceCategories = map[string]bool{
	"delivery_zone":   true,
	"restricted_zone": true,
	"toll_zone":       true,
	"customer_area":   true,
}

// API request structure.
// Coordinates are received as [latitude, longitude].
type CreateGeofencePayload struct {
	Name        string      `json:"name"`
	Description string      `json:"description"`
	Category    string      `json:"category"`
	Coordinates [][]float64 `json:"coordinates"`
}

// Standard API response.
type GeofenceAPIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  string      `json:"time_ns"`
}

// Write JSON response with execution time.
func writeGeofenceResponse(
	w http.ResponseWriter,
	statusCode int,
	start time.Time,
	response GeofenceAPIResponse,
) {
	response.TimeNs = fmt.Sprintf("%d", time.Since(start).Nanoseconds())

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	if err := json.NewEncoder(w).Encode(response); err != nil {
		// The response may already have been partially written.
		return
	}
}

// Validate and convert API coordinates into PostGIS WKT.
//
// API:     [latitude, longitude]
// PostGIS: longitude latitude
func coordinatesToWKT(coordinates [][]float64) (string, error) {

	if len(coordinates) < 4 {
		return "", fmt.Errorf("polygon must contain at least 4 coordinate points")
	}

	var points []string

	for i, coordinate := range coordinates {

		if len(coordinate) != 2 {
			return "", fmt.Errorf("coordinate %d must contain latitude and longitude", i)
		}

		lat := coordinate[0]
		lng := coordinate[1]

		if lat < -90 || lat > 90 {
			return "", fmt.Errorf("invalid latitude at coordinate %d", i)
		}

		if lng < -180 || lng > 180 {
			return "", fmt.Errorf("invalid longitude at coordinate %d", i)
		}

		// PostGIS expects longitude first.
		point := fmt.Sprintf("%.15f %.15f", lng, lat)
		points = append(points, point)
	}

	// A polygon must be closed.
	first := coordinates[0]
	last := coordinates[len(coordinates)-1]

	if first[0] != last[0] || first[1] != last[1] {
		return "", fmt.Errorf("polygon must be closed: first and last coordinates must match")
	}

	wkt := fmt.Sprintf(
		"POLYGON((%s))",
		strings.Join(points, ", "),
	)

	return wkt, nil
}

// POST /geofences
func HandleCreateGeofence(dbPool *pgxpool.Pool) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodPost {
			writeGeofenceResponse(w, http.StatusMethodNotAllowed, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		var req CreateGeofencePayload

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeGeofenceResponse(w, http.StatusBadRequest, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Invalid request payload",
				})
			return
		}

		// Validate name.
		req.Name = strings.TrimSpace(req.Name)

		if req.Name == "" {
			writeGeofenceResponse(w, http.StatusBadRequest, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Geofence name is required",
				})
			return
		}

		// Validate category.
		if !geofenceCategories[req.Category] {
			writeGeofenceResponse(w, http.StatusBadRequest, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Invalid category. Allowed: delivery_zone, restricted_zone, toll_zone, customer_area",
				})
			return
		}

		// Validate polygon and convert coordinates to WKT.
		wkt, err := coordinatesToWKT(req.Coordinates)

		if err != nil {
			writeGeofenceResponse(w, http.StatusBadRequest, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   err.Error(),
				})
			return
		}

		// Insert only valid polygons.
		query := `
			INSERT INTO geofences (
				name,
				description,
				category,
				polygon,
				created_at,
				updated_at
			)
			SELECT
				$1,
				$2,
				$3,
				ST_GeomFromText($4, 4326),
				NOW(),
				NOW()
			WHERE ST_IsValid(ST_GeomFromText($4, 4326))
			RETURNING id, created_at
		`

		var geofenceID int
		var createdAt time.Time

		err = dbPool.QueryRow(
			r.Context(),
			query,
			req.Name,
			req.Description,
			req.Category,
			wkt,
		).Scan(&geofenceID, &createdAt)

		if err != nil {

			if err == pgx.ErrNoRows {
				writeGeofenceResponse(w, http.StatusBadRequest, start,
					GeofenceAPIResponse{
						Success: false,
						Error:   "Invalid polygon geometry",
					})
				return
			}

			writeGeofenceResponse(w, http.StatusInternalServerError, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Unable to create geofence",
				})
			return
		}

		writeGeofenceResponse(w, http.StatusCreated, start,
			GeofenceAPIResponse{
				Success: true,
				Data: map[string]interface{}{
					"id":          geofenceID,
					"name":        req.Name,
					"description": req.Description,
					"category":    req.Category,
					"created_at":  createdAt,
					"message":     "Geofence created successfully",
				},
			})
	}
}

// GET /geofences?category=delivery_zone
func HandleGetGeofences(dbPool *pgxpool.Pool) http.HandlerFunc {

	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodGet {
			writeGeofenceResponse(w, http.StatusMethodNotAllowed, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		category := r.URL.Query().Get("category")

		if category != "" && !geofenceCategories[category] {
			writeGeofenceResponse(w, http.StatusBadRequest, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Invalid geofence category",
				})
			return
		}

		query := `
			SELECT
				id,
				name,
				COALESCE(description, ''),
				category,
				ST_AsGeoJSON(polygon),
				created_at,
				updated_at
			FROM geofences
			WHERE ($1 = '' OR category = $1)
			ORDER BY created_at DESC
		`

		rows, err := dbPool.Query(
			r.Context(),
			query,
			category,
		)

		if err != nil {
			writeGeofenceResponse(w, http.StatusInternalServerError, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Unable to retrieve geofences",
				})
			return
		}

		defer rows.Close()

		features := []map[string]interface{}{}

		for rows.Next() {

			var id int
			var name string
			var description string
			var category string
			var geometryJSON string
			var createdAt time.Time
			var updatedAt time.Time

			if err := rows.Scan(
				&id,
				&name,
				&description,
				&category,
				&geometryJSON,
				&createdAt,
				&updatedAt,
			); err != nil {

				writeGeofenceResponse(w, http.StatusInternalServerError, start,
					GeofenceAPIResponse{
						Success: false,
						Error:   "Unable to read geofence records",
					})
				return
			}

			var geometry map[string]interface{}

			if err := json.Unmarshal([]byte(geometryJSON), &geometry); err != nil {
				writeGeofenceResponse(w, http.StatusInternalServerError, start,
					GeofenceAPIResponse{
						Success: false,
						Error:   "Unable to parse geofence geometry",
					})
				return
			}

			feature := map[string]interface{}{
				"type":     "Feature",
				"geometry": geometry,
				"properties": map[string]interface{}{
					"id":          id,
					"name":        name,
					"description": description,
					"category":    category,
					"created_at":  createdAt,
					"updated_at":  updatedAt,
				},
			}

			features = append(features, feature)
		}

		if err := rows.Err(); err != nil {
			writeGeofenceResponse(w, http.StatusInternalServerError, start,
				GeofenceAPIResponse{
					Success: false,
					Error:   "Error while reading geofences",
				})
			return
		}

		featureCollection := map[string]interface{}{
			"type":     "FeatureCollection",
			"features": features,
		}

		writeGeofenceResponse(w, http.StatusOK, start,
			GeofenceAPIResponse{
				Success: true,
				Data:    featureCollection,
			})
	}
}

// Keep context imported for future handler use.
var _ = context.Background
