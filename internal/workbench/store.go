package workbench

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	_ "modernc.org/sqlite"
)

const schema = `
-- Saved model connection metadata. Credentials live in the system keyring.
CREATE TABLE connections (
  id TEXT PRIMARY KEY, -- Stable credential and connection identifier.
  metadata_json TEXT NOT NULL -- User label, endpoint and model identifier.
);
-- Immutable dataset metadata and samples captured at import.
CREATE TABLE datasets (
  id TEXT PRIMARY KEY, -- Local dataset identifier.
  metadata_json TEXT NOT NULL, -- Provenance and sample counts.
  samples_json TEXT NOT NULL -- Ordered samples and scoring inputs.
);
-- Execution history and current aggregate statistics.
CREATE TABLE runs (
  id TEXT PRIMARY KEY, -- Execution identifier.
  started_at TEXT NOT NULL, -- UTC creation order for history queries.
  metadata_json TEXT NOT NULL -- Configuration, state, and aggregate statistics.
);
-- Newest executions are retrieved before request rows.
CREATE INDEX runs_started_at ON runs(started_at DESC, id DESC);
-- Details and indexable outcome for each measured work item.
CREATE TABLE results (
  run_id TEXT NOT NULL, -- Owning run identifier.
  idx INTEGER NOT NULL, -- Stable work item position.
  sample_id TEXT NOT NULL, -- Sample identifier for paired comparisons.
  subset TEXT NOT NULL, -- Sample's dataset group.
  outcome TEXT NOT NULL, -- Common status used to summarize and filter.
  payload_json TEXT NOT NULL, -- Model response, timing, and score evidence.
  PRIMARY KEY (run_id, idx)
);
PRAGMA user_version = 1;`

func openStore(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := prepareStore(db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func prepareStore(db *sql.DB) error {
	if _, err := db.Exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;"); err != nil {
		return err
	}
	var version int
	if err := db.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version == 0 {
		tx, err := db.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err := tx.Exec(schema); err != nil {
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	} else if version != 1 {
		return fmt.Errorf("unsupported workspace database version %d", version)
	}
	_, err := db.Exec(`UPDATE runs SET metadata_json=json_set(
		metadata_json, '$.state', 'interrupted', '$.ended_at', ?
	) WHERE json_extract(metadata_json, '$.state')='running'`, now())
	return err
}

func now() string {
	return time.Now().UTC().Format("2006-01-02T15:04:05.000000000Z")
}

type rowScanner interface {
	Scan(...any) error
}

func decodeRow[T any](row rowScanner) (value T, err error) {
	var data []byte
	if err := row.Scan(&data); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return value, errors.New("not_found")
		}
		return value, err
	}
	err = json.Unmarshal(data, &value)
	return value, err
}

func decodeRows[T any](db *sql.DB, query string, args ...any) ([]T, error) {
	rows, err := db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	values := []T{}
	for rows.Next() {
		value, err := decodeRow[T](rows)
		if err != nil {
			return nil, err
		}
		values = append(values, value)
	}
	return values, rows.Err()
}

func setRun(tx interface {
	Exec(string, ...any) (sql.Result, error)
}, run Run) error {
	data, err := json.Marshal(run)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`INSERT INTO runs (id, started_at, metadata_json) VALUES (?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET metadata_json=excluded.metadata_json`, run.ID, run.StartedAt, string(data))
	return err
}

func saveBatch(db *sql.DB, run Run, batch []Result) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, result := range batch {
		data, err := json.Marshal(result)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`INSERT INTO results
			(run_id, idx, sample_id, subset, outcome, payload_json) VALUES (?, ?, ?, ?, ?, ?)`,
			run.ID, result.Index, result.SampleID, result.Subset, result.Outcome, string(data)); err != nil {
			return err
		}
	}
	if err := setRun(tx, run); err != nil {
		return err
	}
	return tx.Commit()
}

func requestedPage(offset, limit int) bool {
	return offset >= 0 && limit > 0 && limit <= 200
}
