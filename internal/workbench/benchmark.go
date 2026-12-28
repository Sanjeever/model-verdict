package workbench

import (
	"context"
	"errors"
	"math"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Sanjeever/model-verdict/internal/chat"
)

const perfVersion = "closed-loop-v1"

type BenchmarkSpec struct {
	// Name is the history label.
	Name string `json:"name"`
	// ConnectionID selects the endpoint.
	ConnectionID string `json:"connection_id"`
	// Prompt is the repeated workload when DatasetID is empty.
	Prompt string `json:"prompt"`
	// DatasetID selects an optional dataset to replay in stable order.
	DatasetID string `json:"dataset_id"`
	// Levels is the increasing sequence of concurrency limits.
	Levels []int `json:"levels"`
	// Requests is the measured request count per level.
	Requests int `json:"requests"`
	// Warmup is the excluded request count per level.
	Warmup int `json:"warmup"`
	// MaxTokens limits each generated response.
	MaxTokens int `json:"max_tokens"`
	// RequestUsage asks the endpoint for final stream usage.
	RequestUsage bool `json:"request_usage"`
}

type Stage struct {
	// Level is the maximum concurrency.
	Level int `json:"level"`
	// Planned is the number of measured requests.
	Planned int `json:"planned"`
	// Finished counts measured results including failures.
	Finished int `json:"finished"`
	// Successful counts valid, finished responses.
	Successful int `json:"successful"`
	// WarmupFinished counts observed warm-up attempts.
	WarmupFinished int `json:"warmup_finished"`
	// WarmupFailed counts failed warm-up attempts.
	WarmupFailed int `json:"warmup_failed"`
	// ElapsedMS spans dispatch through the last measured response.
	ElapsedMS float64 `json:"elapsed_ms"`
	// RequestsPerSecond counts successful requests per measured second.
	RequestsPerSecond *float64 `json:"requests_per_second"`
	// OutputTokensPerSecond requires known usage for all successful requests.
	OutputTokensPerSecond *float64 `json:"output_tokens_per_second"`
	// UsageSamples counts successful requests with known output token usage.
	UsageSamples int `json:"usage_samples"`
	// P50MS is the nearest-rank median successful latency.
	P50MS *float64 `json:"p50_ms"`
	// P95MS is the nearest-rank p95 successful latency.
	P95MS *float64 `json:"p95_ms"`
	// FirstTextP95MS is the nearest-rank p95 time to visible text.
	FirstTextP95MS *float64 `json:"first_text_p95_ms"`
	// FirstTextSamples counts successful requests with a visible text timestamp.
	FirstTextSamples int `json:"first_text_samples"`
}

type stageMeasurements struct {
	// stage holds observed and scheduled counts.
	stage Stage
	// latencies holds successful end-to-end times for quantiles.
	latencies []float64
	// firstText holds visible-text times from successful responses.
	firstText []float64
	// tokens sums reported usage for successful requests.
	tokens int64
}

func (s *Service) StartBenchmark(spec BenchmarkSpec) (Run, error) {
	spec.Name, spec.Prompt = strings.TrimSpace(spec.Name), strings.TrimSpace(spec.Prompt)
	if spec.Name == "" || len(spec.Name) > 160 || (spec.Prompt == "") == (spec.DatasetID == "") ||
		len(spec.Prompt) > 64000 || len(spec.Levels) == 0 || len(spec.Levels) > 12 || spec.Requests < 1 ||
		spec.Requests > 2000 || spec.Warmup < 0 || spec.Warmup > 200 || spec.MaxTokens < 1 || spec.MaxTokens > 32768 {
		return Run{}, errors.New("invalid_benchmark")
	}
	for i, level := range spec.Levels {
		if level < 1 || level > 64 || level > spec.Requests || (i > 0 && level <= spec.Levels[i-1]) {
			return Run{}, errors.New("invalid_benchmark_levels")
		}
	}
	connection, conn, err := s.connection(spec.ConnectionID)
	if err != nil {
		return Run{}, err
	}
	run := Run{
		ID: newID(), Kind: "benchmark", Name: spec.Name, State: "running", StartedAt: now(),
		Connection: connection, Benchmark: &spec, ProtocolVersion: perfVersion,
		Planned: len(spec.Levels) * spec.Requests,
	}
	prompts := []string{spec.Prompt}
	if spec.DatasetID != "" {
		dataset, samples, err := s.dataset(spec.DatasetID)
		if err != nil {
			return Run{}, err
		}
		run.Dataset = &dataset
		prompts = make([]string, len(samples))
		for i, sample := range samples {
			prompts[i] = effectivePrompt(sample)
		}
	}
	return s.launch(run, func(ctx context.Context, run Run) error {
		return s.runBenchmark(ctx, &run, conn, prompts)
	})
}

func (s *Service) runBenchmark(ctx context.Context, run *Run, conn chat.Connection, prompts []string) error {
	spec := *run.Benchmark
	options := chat.Options{Stream: true, IncludeUsage: spec.RequestUsage, MaxTokens: spec.MaxTokens}
	for round, level := range spec.Levels {
		if ctx.Err() != nil {
			break
		}
		stats := stageMeasurements{stage: Stage{Level: level, Planned: spec.Requests}}
		warm := measure(ctx, spec.Warmup, level, func(ctx context.Context, i int) Result {
			reply, err := s.client.Complete(ctx, conn, prompts[i%len(prompts)], options)
			return measured(i, "", reply, err)
		})
		for result := range warm {
			stats.stage.WarmupFinished++
			if result.Outcome != "success" {
				stats.stage.WarmupFailed++
			}
		}
		started := time.Now()
		measurements := measure(ctx, spec.Requests, level, func(ctx context.Context, i int) Result {
			prompt := prompts[(i+spec.Warmup)%len(prompts)]
			reply, err := s.client.Complete(ctx, conn, prompt, options)
			result := measured(round*spec.Requests+i, excerpt(prompt), reply, err)
			result.Stage = level
			result.StageElapsedMS = milliseconds(time.Since(started))
			result.Output = excerpt(result.Output)
			return result
		})
		if err := s.record(run, measurements, stats.observe); err != nil {
			return err
		}
		run.Stages = append(run.Stages, stats.summary())
		if err := setRun(s.db, *run); err != nil {
			return err
		}
	}
	return nil
}

func excerpt(text string) string {
	const limit = 16 << 10
	if len(text) <= limit {
		return text
	}
	end := limit
	for !utf8.RuneStart(text[end]) {
		end--
	}
	return text[:end] + "…"
}

func (s *Service) StageResults(id string, level, offset, limit int) ([]Result, error) {
	if !requestedPage(offset, limit) {
		return nil, errors.New("invalid_page")
	}
	run, err := s.Run(id)
	if err != nil {
		return nil, err
	}
	if run.Benchmark == nil {
		return nil, errors.New("not_found")
	}
	round := slices.Index(run.Benchmark.Levels, level)
	if round < 0 {
		return nil, errors.New("not_found")
	}
	start := round * run.Benchmark.Requests
	values, err := decodeRows[Result](s.db, `SELECT json_remove(payload_json, '$.output', '$.prompt')
		FROM results WHERE run_id=? AND idx>=? AND idx<? ORDER BY idx LIMIT ? OFFSET ?`, id, start, start+run.Benchmark.Requests, limit, offset)
	return values, storeError(err)
}

func (m *stageMeasurements) observe(result Result) {
	m.stage.Finished++
	m.stage.ElapsedMS = max(m.stage.ElapsedMS, result.StageElapsedMS)
	if result.Outcome != "success" {
		return
	}
	m.stage.Successful++
	m.latencies = append(m.latencies, result.LatencyMS)
	if result.FirstTextMS != nil {
		m.firstText = append(m.firstText, *result.FirstTextMS)
	}
	if result.OutputTokens != nil {
		m.stage.UsageSamples++
		m.tokens += int64(*result.OutputTokens)
	}
}

func (m *stageMeasurements) summary() Stage {
	stage := m.stage
	stage.FirstTextSamples = len(m.firstText)
	stage.P50MS, stage.P95MS = quantile(m.latencies, .5), quantile(m.latencies, .95)
	stage.FirstTextP95MS = quantile(m.firstText, .95)
	if seconds := stage.ElapsedMS / 1000; seconds > 0 {
		requests := float64(stage.Successful) / seconds
		stage.RequestsPerSecond = &requests
		if stage.Successful > 0 && stage.UsageSamples == stage.Successful {
			tokens := float64(m.tokens) / seconds
			stage.OutputTokensPerSecond = &tokens
		}
	}
	return stage
}

func quantile(values []float64, rank float64) *float64 {
	if len(values) == 0 {
		return nil
	}
	slices.Sort(values)
	value := values[int(math.Ceil(rank*float64(len(values))))-1]
	return &value
}

func milliseconds(duration time.Duration) float64 {
	return float64(duration) / float64(time.Millisecond)
}
