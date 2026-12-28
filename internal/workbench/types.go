// Package workbench coordinates local datasets, evaluations, and benchmarks.
package workbench

type Connection struct {
	// ID identifies the saved model connection.
	ID string `json:"id"`
	// Name is the display label for this connection.
	Name string `json:"name"`
	// Endpoint is the resolved Chat Completions URL.
	Endpoint string `json:"endpoint"`
	// Model is the provider's model identifier.
	Model string `json:"model"`
	// HasKey reports whether the connection references a credential.
	HasKey bool `json:"has_key"`
}

type Sample struct {
	// ID identifies a sample within this dataset revision.
	ID string `json:"id"`
	// Input is the task statement or prompt.
	Input string `json:"input"`
	// Expected is the reference answer for the chosen scoring rule.
	Expected string `json:"expected"`
	// Scorer is exact, numeric, or choice.
	Scorer string `json:"scorer"`
	// Subset groups samples for per-subset sampling.
	Subset string `json:"subset"`
	// Choices stores ordered choice labels beginning at A.
	Choices []string `json:"choices,omitempty"`
}

type Dataset struct {
	// ID identifies the immutable imported dataset.
	ID string `json:"id"`
	// Name is the display name chosen at import.
	Name string `json:"name"`
	// Source identifies the import file or upstream dataset.
	Source string `json:"source"`
	// Revision is a content digest of the imported bytes.
	Revision string `json:"revision"`
	// License describes the verified license for a known upstream source.
	License string `json:"license,omitempty"`
	// Count is the total number of valid samples.
	Count int `json:"count"`
	// Subsets maps each subset to its sample count.
	Subsets map[string]int `json:"subsets"`
}

type RunSpec struct {
	// Name is the run label used in history.
	Name string `json:"name"`
	// ConnectionID references the saved model connection.
	ConnectionID string `json:"connection_id"`
	// DatasetID references an immutable evaluation dataset.
	DatasetID string `json:"dataset_id"`
	// Limit is the sample cap per subset. Zero selects all samples.
	Limit int `json:"limit"`
	// Parallel caps the number of in-flight evaluation requests.
	Parallel int `json:"parallel"`
	// MaxTokens caps each completion.
	MaxTokens int `json:"max_tokens"`
	// Temperature is the requested sampling temperature, if supplied.
	Temperature *float64 `json:"temperature"`
}

type Run struct {
	// ID identifies this execution and its result rows.
	ID string `json:"id"`
	// Kind identifies the execution as an evaluation or benchmark.
	Kind string `json:"kind"`
	// Name is the run label captured at launch.
	Name string `json:"name"`
	// State tracks running, completed, cancelled, interrupted, or failed.
	State string `json:"state"`
	// Connection is the connection snapshot with credential metadata only.
	Connection Connection `json:"connection"`
	// Dataset is the input dataset snapshot when present.
	Dataset *Dataset `json:"dataset,omitempty"`
	// Evaluation is the frozen evaluation configuration.
	Evaluation *RunSpec `json:"evaluation,omitempty"`
	// Benchmark is the frozen performance workload.
	Benchmark *BenchmarkSpec `json:"benchmark,omitempty"`
	// Stages holds completed or interrupted benchmark stages.
	Stages []Stage `json:"stages,omitempty"`
	// ProtocolVersion identifies the sampling, prompts, and scorer semantics.
	ProtocolVersion string `json:"protocol_version"`
	// Planned is the number of measured work items.
	Planned int `json:"planned"`
	// Finished is the number of measured work items with persisted results.
	Finished int `json:"finished"`
	// Scored is the number of evaluation samples with computable scores.
	Scored int `json:"scored"`
	// Correct is the number of samples with a passing score.
	Correct int `json:"correct"`
	// Errors is the number of persisted requests or scores that failed.
	Errors int `json:"errors"`
	// StartedAt is the UTC timestamp for the execution's start.
	StartedAt string `json:"started_at"`
	// EndedAt is the UTC timestamp for terminal executions.
	EndedAt string `json:"ended_at,omitempty"`
	// Error is a stable error code if the execution ended due to a local failure.
	Error string `json:"error,omitempty"`
}

type Result struct {
	// Index is the stable work item position within the run.
	Index int `json:"index"`
	// Stage is the benchmark concurrency level for this result.
	Stage int `json:"stage,omitempty"`
	// StageElapsedMS is elapsed time within the measured stage.
	StageElapsedMS float64 `json:"stage_elapsed_ms,omitempty"`
	// SampleID pairs results from the same sample across evaluation runs.
	SampleID string `json:"sample_id,omitempty"`
	// Subset is the sample's dataset group.
	Subset string `json:"subset,omitempty"`
	// Prompt is the effective prompt sent to the provider.
	Prompt string `json:"prompt"`
	// Expected is the reference answer for evaluations.
	Expected string `json:"expected,omitempty"`
	// Output is the visible model response, including any partial text.
	Output string `json:"output"`
	// Extracted is the normalized answer selected by the scoring rule.
	Extracted string `json:"extracted,omitempty"`
	// Outcome is correct, incorrect, invalid_answer, failed, or cancelled.
	Outcome string `json:"outcome"`
	// Error is a stable request error code.
	Error string `json:"error,omitempty"`
	// Model is the identifier reported by the provider.
	Model string `json:"model,omitempty"`
	// FinishReason describes the generation termination.
	FinishReason string `json:"finish_reason,omitempty"`
	// HTTPStatus is the upstream status, or zero if no headers arrived.
	HTTPStatus int `json:"http_status,omitempty"`
	// InputTokens is the provider-reported prompt token count.
	InputTokens *int `json:"input_tokens"`
	// OutputTokens is the provider-reported completion token count.
	OutputTokens *int `json:"output_tokens"`
	// LatencyMS is the request's end-to-end elapsed time in milliseconds.
	LatencyMS float64 `json:"latency_ms"`
	// FirstTextMS is the first visible streamed content time when measured.
	FirstTextMS *float64 `json:"first_text_ms"`
}

type Pair struct {
	// Index is the common work item position in the two matching inputs.
	Index int `json:"index"`
	// SampleID identifies the evaluated sample.
	SampleID string `json:"sample_id"`
	// Subset is the sample's dataset group.
	Subset string `json:"subset"`
	// Baseline is the baseline run's outcome.
	Baseline string `json:"baseline"`
	// Candidate is the candidate run's outcome.
	Candidate string `json:"candidate"`
}

type Comparison struct {
	// Baseline is the reference run metadata.
	Baseline Run `json:"baseline"`
	// Candidate is the new run metadata.
	Candidate Run `json:"candidate"`
	// Regressions is the number of scoreable samples changing from correct to incorrect.
	Regressions int `json:"regressions"`
	// Improvements is the number changing from incorrect to correct.
	Improvements int `json:"improvements"`
	// Comparable is the number of pairs with usable scoring outcomes.
	Comparable int `json:"comparable"`
	// Pairs holds the requested page of matched sample outcomes.
	Pairs []Pair `json:"pairs"`
	// TotalPairs is the number of pairs visible with the requested filter.
	TotalPairs int `json:"total_pairs"`
}
