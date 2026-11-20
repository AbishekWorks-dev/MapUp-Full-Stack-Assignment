package main

import (
	"context"
	"log"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
)

// func connectDB() *pgx.Conn {

// 	conn, err := pgx.Connect(
// 		context.Background(),
// 		"host=127.0.0.1 port=5433 user=mapup_user password=MapUpLocal_2026! dbname=mapup_db sslmode=disable",
// 	)

// 	if err != nil {
// 		log.Fatal("Database connection failed:", err)
// 	}

// 	log.Println("PostgreSQL connected successfully!")

// 	return conn
// }

func ConnectDBPool() *pgxpool.Pool {
	// Look for DATABASE_URL environment variable set in docker-compose.yml
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		// Fallback for local development outside Docker
		dsn = "host=127.0.0.1 port=5433 user=mapup_user password=MapUpLocal_2026! dbname=mapup_db sslmode=disable"
		log.Println("No DATABASE_URL environment variable found. Falling back to local connection.")
	} else {
		log.Println("Connecting to database using Docker environment configuration...")
	}

	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		log.Fatalf("Unable to parse database config: %v\n", err)
	}

	dbPool, err := pgxpool.NewWithConfig(context.Background(), config)
	if err != nil {
		log.Fatalf("Unable to create connection pool: %v\n", err)
	}

	// Verify the connection
	if err := dbPool.Ping(context.Background()); err != nil {
		log.Fatalf("Database connection failed: %v\n", err)
	}

	log.Println("PostgreSQL connection pool established successfully!")
	return dbPool
}

// func connectDBPool() *pgxpool.Pool {
// 	connString := "host=127.0.0.1 port=5433 user=mapup_user password=MapUpLocal_2026! dbname=mapup_db sslmode=disable"

// 	pool, err := pgxpool.New(context.Background(), connString)
// 	if err != nil {
// 		log.Fatal("Unable to create connection pool: ", err)
// 	}

// 	log.Println("PostgreSQL connection pool established successfully!")
// 	return pool
// }

// func connectDBPool() *pgxpool.Pool {
// 	connString := "host=127.0.0.1 port=5432 user=mapup_user password=MapUpLocal_2026! dbname=mapup_db sslmode=disable"

// 	// 1. Parse the base connection string into a configuration struct
// 	config, err := pgxpool.ParseConfig(connString)
// 	if err != nil {
// 		log.Fatalf("Unable to parse connection string: %v\n", err)
// 	}

// 	// 2. Tune production connection limits
// 	config.MaxConns = 30                       // Maximum active/idle connections in pool
// 	config.MinConns = 5                        // Minimum warm connections kept open
// 	config.MaxConnLifetime = 1 * time.Hour     // Maximum lifetime of a single connection
// 	config.MaxConnIdleTime = 30 * time.Minute  // Max idle time before closing connection
// 	config.HealthCheckPeriod = 1 * time.Minute // Frequency of background liveness checks

// 	// 3. Set connection timeout via connection string parameters if needed
// 	// (e.g., connect_timeout=5 seconds)

// 	// 4. Create the pool with the customized configuration
// 	pool, err := pgxpool.NewWithConfig(context.Background(), config)
// 	if err != nil {
// 		log.Fatalf("Unable to create connection pool: %v\n", err)
// 	}

// 	// 5. Verify the pool is responsive
// 	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
// 	defer cancel()

// 	if err := pool.Ping(ctx); err != nil {
// 		log.Fatalf("Database ping failed: %v\n", err)
// 	}

// 	log.Println("Production PostgreSQL connection pool established successfully!")
// 	return pool
// }
