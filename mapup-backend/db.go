package main

import (
	"context"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
)

func ConnectDBPool() (*pgxpool.Pool, error) {

	dsn := os.Getenv("DATABASE_URL")

	if dsn == "" {
		// Local development outside Docker
		dsn = "host=127.0.0.1 port=5433 user=mapup_user password=MapUpLocal_2026! dbname=mapup_db sslmode=disable"
	}

	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("unable to parse database config: %w", err)
	}

	dbPool, err := pgxpool.NewWithConfig(context.Background(), config)
	if err != nil {
		return nil, fmt.Errorf("unable to create connection pool: %w", err)
	}

	// Verify database connectivity
	if err := dbPool.Ping(context.Background()); err != nil {
		dbPool.Close()
		return nil, fmt.Errorf("database connection failed: %w", err)
	}

	return dbPool, nil
}
