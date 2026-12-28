package workbench

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/Sanjeever/model-verdict/internal/chat"
	"github.com/zalando/go-keyring"
)

const keyringService = "Model Verdict"

type Service struct {
	db       *sql.DB
	client   *chat.Client
	mu       sync.Mutex
	activeID string
	cancel   context.CancelFunc
	closed   bool
	workers  sync.WaitGroup
}

func New(path string) (*Service, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return nil, err
	}
	db, err := openStore(path)
	if err != nil {
		return nil, err
	}
	return &Service{db: db, client: chat.New()}, nil
}

func (s *Service) ServiceShutdown() error {
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		return nil
	}
	s.closed = true
	if s.cancel != nil {
		s.cancel()
	}
	s.mu.Unlock()
	s.workers.Wait()
	s.client.Close()
	return s.db.Close()
}

func newID() string {
	var bytes [16]byte
	rand.Read(bytes[:])
	return hex.EncodeToString(bytes[:])
}

func (s *Service) SaveConnection(name, endpoint, model, key string, allowHTTPKey bool) (Connection, error) {
	name, model, key = strings.TrimSpace(name), strings.TrimSpace(model), strings.TrimSpace(key)
	if name == "" || model == "" || len(name) > 160 || len(model) > 512 || len(key) > 8192 {
		return Connection{}, errors.New("invalid_connection")
	}
	resolved, err := chat.Endpoint(endpoint, key != "" && !allowHTTPKey)
	if err != nil {
		return Connection{}, err
	}
	connection := Connection{ID: newID(), Name: name, Endpoint: resolved, Model: model, HasKey: key != ""}
	if connection.HasKey {
		if err := keyring.Set(keyringService, connection.ID, key); err != nil {
			return Connection{}, errors.New("keyring_unavailable")
		}
	}
	data, err := json.Marshal(connection)
	if err == nil {
		_, err = s.db.Exec("INSERT INTO connections (id, metadata_json) VALUES (?, ?)", connection.ID, string(data))
	}
	if err != nil {
		if connection.HasKey {
			if cleanupErr := keyring.Delete(keyringService, connection.ID); cleanupErr != nil {
				log.Print("could not remove uncommitted model credential")
			}
		}
		return Connection{}, storeError(err)
	}
	return connection, nil
}

func (s *Service) Connections() ([]Connection, error) {
	values, err := decodeRows[Connection](s.db, "SELECT metadata_json FROM connections ORDER BY json_extract(metadata_json, '$.name'), id")
	return values, storeError(err)
}

func (s *Service) connection(id string) (Connection, chat.Connection, error) {
	record, err := decodeRow[Connection](s.db.QueryRow("SELECT metadata_json FROM connections WHERE id=?", id))
	if err != nil {
		return record, chat.Connection{}, storeError(err)
	}
	conn := chat.Connection{Endpoint: record.Endpoint, Model: record.Model}
	if record.HasKey {
		conn.Key, err = keyring.Get(keyringService, id)
		if err != nil {
			return record, chat.Connection{}, errors.New("keyring_unavailable")
		}
	}
	return record, conn, nil
}

func (s *Service) ProbeConnection(ctx context.Context, id string) (Result, error) {
	_, conn, err := s.connection(id)
	if err != nil {
		return Result{}, err
	}
	s.mu.Lock()
	if s.closed || s.activeID != "" {
		s.mu.Unlock()
		return Result{}, errors.New("workspace_busy")
	}
	s.activeID = "probe"
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	s.cancel = cancel
	s.workers.Add(1)
	s.mu.Unlock()
	defer s.release()
	defer cancel()
	result, err := s.client.Complete(ctx, conn, "Reply with OK.", chat.Options{MaxTokens: 16})
	return measured(0, "", result, err), nil
}

func (s *Service) ImportDataset(name, source, data string) (Dataset, error) {
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 160 || len(source) > 512 {
		return Dataset{}, errors.New("invalid_dataset_name")
	}
	samples, err := parseDataset(source, data)
	if err != nil {
		return Dataset{}, err
	}
	dataset := Dataset{ID: newID(), Name: name, Source: source, Revision: revision(data), Count: len(samples), Subsets: map[string]int{}}
	return s.saveDataset(dataset, samples)
}

func (s *Service) saveDataset(dataset Dataset, samples []Sample) (Dataset, error) {
	for _, sample := range samples {
		dataset.Subsets[sample.Subset]++
	}
	metadata, err := json.Marshal(dataset)
	if err != nil {
		return Dataset{}, err
	}
	payload, err := json.Marshal(samples)
	if err != nil {
		return Dataset{}, err
	}
	_, err = s.db.Exec("INSERT INTO datasets (id, metadata_json, samples_json) VALUES (?, ?, ?)", dataset.ID, string(metadata), string(payload))
	return dataset, storeError(err)
}

func (s *Service) Datasets() ([]Dataset, error) {
	values, err := decodeRows[Dataset](s.db, "SELECT metadata_json FROM datasets ORDER BY json_extract(metadata_json, '$.name'), id")
	return values, storeError(err)
}

func (s *Service) dataset(id string) (Dataset, []Sample, error) {
	var metadata, data []byte
	err := s.db.QueryRow("SELECT metadata_json, samples_json FROM datasets WHERE id=?", id).Scan(&metadata, &data)
	if errors.Is(err, sql.ErrNoRows) {
		return Dataset{}, nil, errors.New("not_found")
	}
	if err != nil {
		return Dataset{}, nil, storeError(err)
	}
	var dataset Dataset
	var samples []Sample
	if err := json.Unmarshal(metadata, &dataset); err != nil {
		return Dataset{}, nil, storeError(err)
	}
	if err := json.Unmarshal(data, &samples); err != nil {
		return Dataset{}, nil, storeError(err)
	}
	return dataset, samples, nil
}

func (s *Service) Runs(offset, limit int) ([]Run, error) {
	if !requestedPage(offset, limit) {
		return nil, errors.New("invalid_page")
	}
	values, err := decodeRows[Run](s.db, "SELECT metadata_json FROM runs ORDER BY started_at DESC, id DESC LIMIT ? OFFSET ?", limit, offset)
	return values, storeError(err)
}

func (s *Service) Run(id string) (Run, error) {
	value, err := decodeRow[Run](s.db.QueryRow("SELECT metadata_json FROM runs WHERE id=?", id))
	return value, storeError(err)
}

func (s *Service) Results(id string, offset, limit int) ([]Result, error) {
	if !requestedPage(offset, limit) {
		return nil, errors.New("invalid_page")
	}
	values, err := decodeRows[Result](s.db, `SELECT json_remove(payload_json, '$.output', '$.prompt', '$.expected', '$.extracted')
		FROM results WHERE run_id=? ORDER BY idx LIMIT ? OFFSET ?`, id, limit, offset)
	return values, storeError(err)
}

func (s *Service) Result(id string, index int) (Result, error) {
	value, err := decodeRow[Result](s.db.QueryRow("SELECT payload_json FROM results WHERE run_id=? AND idx=?", id, index))
	return value, storeError(err)
}

func (s *Service) StartEvaluation(spec RunSpec) (Run, error) {
	spec.Name = strings.TrimSpace(spec.Name)
	if spec.Name == "" || len(spec.Name) > 160 || spec.Limit < 0 || spec.Limit > maxSamples ||
		spec.Parallel < 1 || spec.Parallel > 32 || spec.MaxTokens < 1 || spec.MaxTokens > 32768 ||
		(spec.Temperature != nil && (*spec.Temperature < 0 || *spec.Temperature > 2)) {
		return Run{}, errors.New("invalid_evaluation")
	}
	connection, conn, err := s.connection(spec.ConnectionID)
	if err != nil {
		return Run{}, err
	}
	dataset, samples, err := s.dataset(spec.DatasetID)
	if err != nil {
		return Run{}, err
	}
	samples = selectSamples(samples, spec.Limit)
	run := Run{
		ID: newID(), Kind: "evaluation", Name: spec.Name, State: "running", StartedAt: now(),
		Connection: connection, Dataset: &dataset, Evaluation: &spec, ProtocolVersion: evaluationVersion,
		Planned: len(samples),
	}
	return s.launch(run, func(ctx context.Context, run Run) error {
		return s.runEvaluation(ctx, run, conn, samples)
	})
}

// HasActiveRun reports whether work should continue after hiding the desktop window.
func (s *Service) HasActiveRun() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.activeID != "" && s.activeID != "probe"
}

func (s *Service) Cancel(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if id != s.activeID || s.cancel == nil || id == "probe" {
		return errors.New("run_not_active")
	}
	s.cancel()
	return nil
}

func (s *Service) launch(run Run, execute func(context.Context, Run) error) (Run, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.activeID != "" {
		return Run{}, errors.New("workspace_busy")
	}
	if err := setRun(s.db, run); err != nil {
		return Run{}, storeError(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.activeID, s.cancel = run.ID, cancel
	s.workers.Add(1)
	go func() {
		defer s.workers.Done()
		defer cancel()
		err := execute(ctx, run)
		s.mu.Lock()
		defer s.mu.Unlock()
		defer func() { s.activeID, s.cancel = "", nil }()
		saved, readErr := s.Run(run.ID)
		if readErr != nil {
			log.Print("could not read run state at completion: ", readErr)
			return
		}
		saved.EndedAt = now()
		switch {
		case err != nil:
			saved.State, saved.Error = "failed", "storage_error"
			log.Print("could not persist run results: ", err)
		case ctx.Err() == nil && saved.Finished == saved.Planned:
			saved.State = "completed"
		default:
			saved.State = "cancelled"
		}
		if err := setRun(s.db, saved); err != nil {
			log.Print("could not write terminal run state: ", err)
		}
	}()
	return run, nil
}

func (s *Service) release() {
	s.mu.Lock()
	s.activeID, s.cancel = "", nil
	s.mu.Unlock()
	s.workers.Done()
}

func (s *Service) runEvaluation(ctx context.Context, run Run, conn chat.Connection, samples []Sample) error {
	spec := *run.Evaluation
	results := measure(ctx, len(samples), spec.Parallel, func(ctx context.Context, i int) Result {
		sample := samples[i]
		prompt := effectivePrompt(sample)
		response, err := s.client.Complete(ctx, conn, prompt, chat.Options{MaxTokens: spec.MaxTokens, Temperature: spec.Temperature})
		result := measured(i, prompt, response, err)
		result.SampleID, result.Subset, result.Expected = sample.ID, sample.Subset, sample.Expected
		if err == nil {
			result.Extracted, result.Outcome = evaluateAnswer(sample, response.Text)
		}
		return result
	})
	return s.record(&run, results, nil)
}

func measure(ctx context.Context, total, parallel int, request func(context.Context, int) Result) <-chan Result {
	parallel = min(parallel, total)
	results := make(chan Result, parallel)
	if total == 0 {
		close(results)
		return results
	}
	jobs := make(chan int)
	var workers sync.WaitGroup
	workers.Add(parallel)
	for range parallel {
		go func() {
			defer workers.Done()
			for i := range jobs {
				if ctx.Err() != nil {
					return
				}
				results <- request(ctx, i)
			}
		}()
	}
	go func() {
		defer close(jobs)
		for i := range total {
			select {
			case <-ctx.Done():
				return
			case jobs <- i:
			}
		}
	}()
	go func() {
		workers.Wait()
		close(results)
	}()
	return results
}

func (s *Service) record(run *Run, results <-chan Result, observe func(Result)) error {
	var saveErr error
	for first := range results {
		if saveErr != nil {
			continue
		}
		batch := make([]Result, 0, 32)
		batch = append(batch, first)
	collect:
		for len(batch) < cap(batch) {
			select {
			case result, open := <-results:
				if !open {
					break collect
				}
				batch = append(batch, result)
			default:
				break collect
			}
		}
		for _, result := range batch {
			if observe != nil {
				observe(result)
			}
			run.Finished++
			switch result.Outcome {
			case "correct":
				run.Correct++
				run.Scored++
			case "incorrect":
				run.Scored++
			case "invalid_answer":
				run.Scored++
				run.Errors++
			case "failed", "cancelled":
				run.Errors++
			}
		}
		saveErr = saveBatch(s.db, *run, batch)
		if saveErr != nil {
			s.mu.Lock()
			if s.cancel != nil {
				s.cancel()
			}
			s.mu.Unlock()
		}
	}
	return saveErr
}

func measured(i int, prompt string, out chat.Result, err error) Result {
	result := Result{
		Index: i, Prompt: prompt, Output: out.Text, Outcome: "success", Model: out.Model,
		FinishReason: out.FinishReason, HTTPStatus: out.HTTPStatus,
		InputTokens: out.PromptTokens, OutputTokens: out.OutputTokens,
		LatencyMS: float64(out.Elapsed) / float64(time.Millisecond),
	}
	if out.FirstText != nil {
		value := float64(*out.FirstText) / float64(time.Millisecond)
		result.FirstTextMS = &value
	}
	if err != nil {
		result.Outcome, result.Error = "failed", err.Error()
		if result.Error == "request_cancelled" {
			result.Outcome = "cancelled"
		}
	}
	return result
}

func storeError(err error) error {
	if err == nil || err.Error() == "not_found" {
		return err
	}
	log.Print("workspace storage: ", err)
	return fmt.Errorf("storage_error")
}
