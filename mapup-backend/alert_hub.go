package main

import (
	"log"
	"sync"

	"github.com/gorilla/websocket"
)

// AlertHub manages WebSocket clients subscribed to geofence alerts.
type AlertHub struct {
	clients    map[*websocket.Conn]bool
	register   chan *websocket.Conn
	unregister chan *websocket.Conn
	broadcast  chan []byte

	mu sync.RWMutex
}

// NewAlertHub initializes a dedicated alert hub.
func NewAlertHub() *AlertHub {
	return &AlertHub{
		clients:    make(map[*websocket.Conn]bool),
		register:   make(chan *websocket.Conn),
		unregister: make(chan *websocket.Conn),
		broadcast:  make(chan []byte, 100),
	}
}

// Run manages alert client registration and broadcasting.
func (h *AlertHub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			total := len(h.clients)
			h.mu.Unlock()

			log.Printf("Alert WebSocket connected. Total clients: %d", total)

		case client := <-h.unregister:
			h.mu.Lock()

			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				client.Close()
			}

			total := len(h.clients)
			h.mu.Unlock()

			log.Printf("Alert WebSocket disconnected. Total clients: %d", total)

		case message := <-h.broadcast:
			h.mu.RLock()

			for client := range h.clients {
				if err := client.WriteMessage(websocket.TextMessage, message); err != nil {
					log.Printf("Alert WebSocket write error: %v", err)

					// Remove clients that can no longer receive messages.
					go func(c *websocket.Conn) {
						h.unregister <- c
					}(client)
				}
			}

			h.mu.RUnlock()
		}
	}
}

// Broadcast sends a generated alert to connected alert subscribers.
func (h *AlertHub) Broadcast(message []byte) {
	h.broadcast <- message
}
