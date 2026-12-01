# MapUp – Geofencing & Real-Time Alert System

A full-stack geofencing and real-time vehicle monitoring application built with **React, Go, PostgreSQL and PostGIS**.

The application allows users to manage vehicles and geofences, monitor vehicle GPS locations, detect geofence entry and exit events, and receive real-time alerts through WebSockets.

## Live Application

- **Frontend:** https://mapup-frontend.onrender.com
- **Backend API:** https://mapup-backend-v794.onrender.com
- **Health Check:** https://mapup-backend-v794.onrender.com/health

## Technology Stack

### Frontend
- React
- JavaScript
- Vite
- React Router
- Leaflet / React Leaflet
- CSS / TailwindCSS

### Backend
- Go
- REST APIs
- Gorilla WebSocket
- PostgreSQL
- PostGIS

### Deployment & Infrastructure
- Docker
- Docker Compose
- Docker Hub
- Render

## Key Features

### 1. Geofence Management
- Create and manage geofences.
- Support for delivery zones, restricted zones, toll zones and customer areas.
- Validate polygon coordinates.
- Store and query geospatial data using PostGIS.

### 2. Vehicle Management
- Register and manage vehicles.
- Store vehicle details and driver information.
- Update vehicle GPS coordinates.
- View vehicle information and location history.

### 3. Real-Time Vehicle Tracking
- Display vehicle locations on an interactive map.
- Track vehicle movements.
- View GPS location history.
- Visualize vehicle movement paths.

### 4. Geofence Event Detection
- Detect vehicle entry into geofences.
- Detect vehicle exit from geofences.
- Generate events only when the vehicle's geofence state changes.
- Use PostGIS spatial queries to determine whether a vehicle is inside a polygon.

### 5. Real-Time Alert System
- Configure alert rules for vehicles and geofences.
- Generate alerts based on entry and exit events.
- Receive real-time event notifications through WebSockets.
- View alert history.

### 6. Monitoring & Analytics
- View violation history.
- Monitor vehicle activity.
- Review location and alert records.

<img width="4312" height="3350" alt="mermaid-diagram" src="https://github.com/user-attachments/assets/e3f72fc5-3d9c-42c5-a6b8-0a7e2d81ccea" />


## System Architecture

```text
                React Frontend
                      |
                REST API / HTTPS
                      |
                  Go Backend
                      |
          +-----------+-----------+
          |                       |
      PostgreSQL              WebSocket
       + PostGIS                  |
          |                       |
     Spatial Queries       Real-Time Alerts
          |
   Geofence Detection
          |
    Entry / Exit Events
          |
      Alert Rules
          |
     Generated Alerts
```

## Project Structure

```text
MapUp-Full-Stack-Assignment/
│
├── MapUp-Frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── service/
│   │   └── utils/
│   ├── Dockerfile
│   └── nginx.conf
│
├── mapup-backend/
│   ├── main.go
│   ├── db.go
│   ├── middleware.go
│   └── ...
│
├── db/
├── docker-compose.yml
└── README.md
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Backend health check |
| GET | `/geofences` | List geofences |
| POST | `/geofences` | Create geofence |
| GET | `/vehicles` | List vehicles |
| POST | `/vehicles` | Register vehicle |
| POST | `/vehicles/location` | Update vehicle location |
| GET | `/vehicles/location/{id}/history` | Vehicle location history |
| GET | `/violations/history` | Violation history |
| GET | `/violations/velocity` | Velocity violation information |
| GET | `/alerts/history` | Generated alert history |
| GET | `/alerts/rules` | Alert rule information |
| WebSocket | `/ws/alerts` | Real-time alert notifications |

## Local Setup

### Prerequisites

Install the following tools:

- Go
- Node.js and npm
- Docker Desktop
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/AbishekWorks-dev/MapUp-Full-Stack-Assignment.git

cd MapUp-Full-Stack-Assignment
```

### 2. Configure Environment Variables

Create a root-level `.env` file.

```env
DB_PASSWORD=your_database_password
VITE_API_BASE_URL=http://localhost:8080
```

Use your own local database credentials. Never commit `.env` files.

### 3. Start the Application Using Docker Compose

```bash
docker compose up --build
```

### 4. Access the Application

- Frontend: http://localhost:3000
- Backend: http://localhost:8080
- Backend health: http://localhost:8080/health

## Running the Frontend Separately

```bash
cd MapUp-Frontend

npm install

npm run dev
```

## Running the Backend Separately

```bash
cd mapup-backend

go mod download

go run .
```

Configure the database connection using the environment variables expected by the backend.

## Real-Time WebSocket

The application exposes the following WebSocket endpoint:

```text
/ws/alerts
```

The frontend establishes a WebSocket connection to receive real-time geofence alert notifications.

Production WebSocket URL:

```text
wss://mapup-backend-v794.onrender.com/ws/alerts
```

## Database

The application uses PostgreSQL with the PostGIS extension.

PostGIS is used for:
- Storing geofence polygon geometries.
- Performing spatial containment checks.
- Detecting vehicle entry and exit transitions.

GPS coordinates are received as latitude and longitude. Spatial point construction uses longitude as X and latitude as Y.

## Deployment

The application is deployed using Docker images and Render.

- Frontend: https://mapup-frontend.onrender.com
- Backend: https://mapup-backend-v794.onrender.com

Docker Hub repositories:

- Frontend: `worksbyabishek/mapup-frontend`
- Backend: `worksbyabishek/mapup-backend`

## Testing

The following scenarios have been tested in the deployed environment:

- Vehicle registration.
- Geofence creation.
- GPS location updates.
- Invalid latitude and longitude validation.
- Geofence entry detection.
- Geofence exit detection.
- Alert generation and database persistence.
- Production WebSocket connection.
- Real-time entry and exit event delivery.

## Demo Video

Demo video: https://youtu.be/pnXDRNtk-6s

The walkthrough will demonstrate the application features, architecture, API functionality, geofence event detection and real-time alert delivery.

## Author

**Abishek**

Full-Stack Developer

GitHub: https://github.com/AbishekWorks-dev
