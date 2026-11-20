package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

func HandleCreateGeofence(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")

		var req GeofenceRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, fmt.Sprintf("Invalid request payload: %v", err), http.StatusBadRequest)
			return
		}

		var wkt string
		var err error

		// Convert JSON coordinates into PostGIS Well-Known Text (WKT)
		switch strings.ToLower(req.ShapeType) {
		case "polygon":
			wkt, err = parsePolygonWKT(req.Coordinates)
		case "corridor":
			wkt, err = parseLineStringWKT(req.Coordinates)
		case "circle":
			wkt, err = parsePointWKT(req.Coordinates)
		default:
			http.Error(w, "Invalid shape_type. Expected 'polygon', 'circle', or 'corridor'", http.StatusBadRequest)
			return
		}

		if err != nil {
			http.Error(w, fmt.Sprintf("Coordinate parsing error: %v", err), http.StatusBadRequest)
			return
		}

		// Insert into PostgreSQL with PostGIS ST_GeomFromText
		query := `
			INSERT INTO geofences (name, category, shape_type, geom, radius, created_at)
			VALUES ($1, $2, $3, ST_GeomFromText($4, 4326), $5, NOW())
			RETURNING id
		`

		var geofenceID int
		err = dbPool.QueryRow(
			context.Background(),
			query,
			req.Name,
			req.Category,
			req.ShapeType,
			wkt,
			req.Radius,
		).Scan(&geofenceID)

		if err != nil {
			http.Error(w, fmt.Sprintf("Database error: %v", err), http.StatusInternalServerError)
			return
		}

		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"id":      geofenceID,
			"message": "Geofence created successfully",
			"name":    req.Name,
		})
	}
}

// --- Helper Functions to Convert JSON Coordinates to WKT ---

// --- Helper Functions to Convert JSON Coordinates to WKT ---

func parsePolygonWKT(coords interface{}) (string, error) {
	slice, ok := coords.([]interface{})
	if !ok {
		return "", fmt.Errorf("invalid polygon coordinates format")
	}

	var points []string
	for _, c := range slice {
		pt, ok := c.([]interface{})
		if !ok || len(pt) < 2 {
			return "", fmt.Errorf("invalid coordinate pair")
		}
		lng, ok1 := pt[0].(float64)
		lat, ok2 := pt[1].(float64)
		if !ok1 || !ok2 {
			return "", fmt.Errorf("invalid coordinate numbers")
		}
		points = append(points, fmt.Sprintf("%f %f", lng, lat))
	}

	return fmt.Sprintf("POLYGON((%s))", strings.Join(points, ", ")), nil
}

func parseLineStringWKT(coords interface{}) (string, error) {
	slice, ok := coords.([]interface{})
	if !ok {
		return "", fmt.Errorf("invalid corridor coordinates format")
	}

	var points []string
	for _, c := range slice {
		pt, ok := c.([]interface{})
		if !ok || len(pt) < 2 {
			return "", fmt.Errorf("invalid coordinate pair")
		}
		lng, ok1 := pt[0].(float64)
		lat, ok2 := pt[1].(float64)
		if !ok1 || !ok2 {
			return "", fmt.Errorf("invalid coordinate numbers")
		}
		points = append(points, fmt.Sprintf("%f %f", lng, lat))
	}

	return fmt.Sprintf("LINESTRING(%s)", strings.Join(points, ", ")), nil
}

func parsePointWKT(coords interface{}) (string, error) {
	pt, ok := coords.([]interface{})
	if !ok || len(pt) < 2 {
		return "", fmt.Errorf("invalid circle center coordinates format")
	}
	lng, ok1 := pt[0].(float64)
	lat, ok2 := pt[1].(float64)
	if !ok1 || !ok2 {
		return "", fmt.Errorf("invalid coordinate numbers")
	}

	return fmt.Sprintf("POINT(%f %f)", lng, lat), nil
}

func HandleGetGeofences(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")

		// Query geofences and convert geometry directly to GeoJSON using PostGIS
		query := `
			SELECT id, name, category, shape_type, radius, ST_AsGeoJSON(geom) AS geometry_json, created_at
			FROM geofences
		`

		rows, err := dbPool.Query(context.Background(), query)
		if err != nil {
			http.Error(w, fmt.Sprintf("Database error: %v", err), http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		// Build a GeoJSON FeatureCollection structure
		features := []map[string]interface{}{}

		for rows.Next() {
			var id int
			var name, category, shapeType string
			var radius float64
			var geomJSON string
			var createdAt string

			if err := rows.Scan(&id, &name, &category, &shapeType, &radius, &geomJSON, &createdAt); err != nil {
				continue
			}

			// Parse the raw GeoJSON string from PostGIS
			var geometry map[string]interface{}
			if err := json.Unmarshal([]byte(geomJSON), &geometry); err != nil {
				continue
			}

			// Construct the GeoJSON Feature
			feature := map[string]interface{}{
				"type":     "Feature",
				"geometry": geometry,
				"properties": map[string]interface{}{
					"id":         id,
					"name":       name,
					"category":   category,
					"shape_type": shapeType,
					"radius":     radius,
					"created_at": createdAt,
				},
			}

			features = append(features, feature)
		}

		featureCollection := map[string]interface{}{
			"type":     "FeatureCollection",
			"features": features,
		}

		json.NewEncoder(w).Encode(featureCollection)
	}
}
