package db

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schemaSQL string

//go:embed seed.sql
var seedSQL string

func HashPassword(p string) string {
	s := sha256.Sum256([]byte("bt_salt:" + p))
	return hex.EncodeToString(s[:])
}

func Connect(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	for range 15 {
		if pool, err := pgxpool.New(ctx, dsn); err == nil {
			if pool.Ping(ctx) == nil {
				return pool, nil
			}
			pool.Close()
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(2 * time.Second):
		}
	}
	return nil, fmt.Errorf("postgres unreachable")
}

func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	_, err := pool.Exec(ctx, schemaSQL)
	return err
}

func SeedDemo(ctx context.Context, pool *pgxpool.Pool) error {
	var cnt int
	if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM users`).Scan(&cnt); err != nil || cnt > 0 {
		return err
	}
	if _, err := pool.Exec(ctx, seedSQL); err != nil {
		return err
	}
	_, err := pool.Exec(ctx, `UPDATE users SET password_hash = $1`, HashPassword("123456"))
	return err
}
