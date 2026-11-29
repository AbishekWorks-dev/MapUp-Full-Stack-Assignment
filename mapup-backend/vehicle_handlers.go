package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type RegisterVehiclePayload struct {
	VehicleNumber string `json:"vehicle_number"`
	DriverName    string `json:"driver_name"`
	VehicleType   string `json:"vehicle_type"`
	Phone         string `json:"phone"`
}

type VehicleAPIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	TimeNs  string      `json:"time_ns"`
}

func writeVehicleResponse(
	w http.ResponseWriter,
	statusCode int,
	start time.Time,
	response VehicleAPIResponse,
) {
	response.TimeNs = fmt.Sprintf("%d", time.Since(start).Nanoseconds())

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	_ = json.NewEncoder(w).Encode(response)
}

func HandleRegisterVehicle(dbPool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		start := time.Now()

		if r.Method != http.MethodPost {
			writeVehicleResponse(w, http.StatusMethodNotAllowed, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "Method not allowed",
				})
			return
		}

		var req RegisterVehiclePayload

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeVehicleResponse(w, http.StatusBadRequest, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "Invalid request payload",
				})
			return
		}

		// Trim whitespace from all fields.
		req.VehicleNumber = strings.TrimSpace(req.VehicleNumber)
		req.DriverName = strings.TrimSpace(req.DriverName)
		req.VehicleType = strings.TrimSpace(req.VehicleType)
		req.Phone = strings.TrimSpace(req.Phone)

		// Validate required fields.
		if req.VehicleNumber == "" ||
			req.DriverName == "" ||
			req.VehicleType == "" ||
			req.Phone == "" {

			writeVehicleResponse(w, http.StatusBadRequest, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "vehicle_number, driver_name, vehicle_type and phone are required",
				})
			return
		}

		query := `
			INSERT INTO vehicles (
				id,
				vehicle_number,
				driver_name,
				vehicle_type,
				phone,
				status,
				created_at,
				updated_at
			)
			VALUES (
				gen_random_uuid()::text,
				$1,
				$2,
				$3,
				$4,
				'active',
				NOW(),
				NOW()
			)
			RETURNING
				id,
				vehicle_number,
				driver_name,
				vehicle_type,
				phone,
				status,
				created_at,
				updated_at
		`

		var vehicle struct {
			ID            string    `json:"id"`
			VehicleNumber string    `json:"vehicle_number"`
			DriverName    string    `json:"driver_name"`
			VehicleType   string    `json:"vehicle_type"`
			Phone         string    `json:"phone"`
			Status        string    `json:"status"`
			CreatedAt     time.Time `json:"created_at"`
			UpdatedAt     time.Time `json:"updated_at"`
		}

		err := dbPool.QueryRow(
			r.Context(),
			query,
			req.VehicleNumber,
			req.DriverName,
			req.VehicleType,
			req.Phone,
		).Scan(
			&vehicle.ID,
			&vehicle.VehicleNumber,
			&vehicle.DriverName,
			&vehicle.VehicleType,
			&vehicle.Phone,
			&vehicle.Status,
			&vehicle.CreatedAt,
			&vehicle.UpdatedAt,
		)

		if err != nil {
			var pgErr *pgconn.PgError

			if errors.As(err, &pgErr) &&
				pgErr.Code == "23505" &&
				pgErr.ConstraintName == "vehicles_vehicle_number_unique" {

				writeVehicleResponse(w, http.StatusConflict, start,
					VehicleAPIResponse{
						Success: false,
						Error:   "vehicle_number already exists",
					})
				return
			}

			writeVehicleResponse(w, http.StatusInternalServerError, start,
				VehicleAPIResponse{
					Success: false,
					Error:   "Unable to register vehicle",
				})
			return
		}

		// if err != nil {
		// 	writeVehicleResponse(w, http.StatusInternalServerError, start,
		// 		VehicleAPIResponse{
		// 			Success: false,
		// 			Error:   "Unable to register vehicle",
		// 		})
		// 	return
		// }

		writeVehicleResponse(w, http.StatusCreated, start,
			VehicleAPIResponse{
				Success: true,
				Data: map[string]interface{}{
					"vehicle": vehicle,
					"message": "Vehicle registered successfully",
				},
			})
	}
}
