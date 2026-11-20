package main

import (
	"encoding/json"
	"log"
	"sync"

	"github.com/gorilla/websocket"
)

// Vehicle represents the telemetry state of a tracked vehicle
type Vehicle struct {
	ID        string  `json:"id"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	Status    string  `json:"status"` // e.g., "inside", "outside"
}

// Hub maintains the set of active clients and broadcasts messages/vehicle states
type Hub struct {
	// Registered WebSocket clients
	clients map[*websocket.Conn]bool

	// Inbound messages from the clients or simulator to broadcast
	broadcast chan []byte

	// Register requests from the clients
	register chan *websocket.Conn

	// Unregister requests from clients
	unregister chan *websocket.Conn

	// Live map of vehicle states
	vehicles map[string]Vehicle

	// Mutex to protect concurrent access to vehicles map
	mu sync.RWMutex
}

// NewHub initializes a new Hub instance
func NewHub() *Hub {
	return &Hub{
		clients:    make(map[*websocket.Conn]bool),
		broadcast:  make(chan []byte),
		register:   make(chan *websocket.Conn),
		unregister: make(chan *websocket.Conn),
		vehicles:   make(map[string]Vehicle),
	}
}

// Run starts the hub's main event loop managing client registrations and broadcasting
func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.clients[client] = true
			log.Printf("Client connected. Total clients: %d", len(h.clients))

		case client := <-h.unregister:
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				client.Close()
				log.Printf("Client disconnected. Total clients: %d", len(h.clients))
			}

		case message := <-h.broadcast:
			for client := range h.clients {
				err := client.WriteMessage(websocket.TextMessage, message)
				if err != nil {
					log.Printf("WebSocket write error: %v", err)
					client.Close()
					delete(h.clients, client)
				}
			}
		}
	}
}

// UpdateVehicle safely updates a vehicle's position in memory and broadcasts it
func (h *Hub) UpdateVehicle(v Vehicle) {
	h.mu.Lock()
	h.vehicles[v.ID] = v
	h.mu.Unlock()

	// Marshal vehicle struct to JSON and queue for broadcast
	payload, err := json.Marshal(v)
	if err == nil {
		h.broadcast <- payload
	}
}

// GetActiveVehicles returns a slice of all currently tracked vehicles
func (h *Hub) GetActiveVehicles() []Vehicle {
	h.mu.RLock()
	defer h.mu.RUnlock()

	vehicles := make([]Vehicle, 0, len(h.vehicles))
	for _, v := range h.vehicles {
		vehicles = append(vehicles, v)
	}
	return vehicles
}
