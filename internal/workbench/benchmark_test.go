package workbench

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
)

func TestBenchmarkExcludesWarmupAndSeparatesStageResults(t *testing.T) {
	var requests atomic.Int64
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		if r.Header.Get("Accept") != "text/event-stream" {
			t.Error("benchmark did not request an SSE stream")
		}
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"ok\"},\"finish_reason\":\"stop\"}]}\n\n")
		fmt.Fprint(w, "data: {\"usage\":{\"completion_tokens\":2},\"choices\":[]}\n\ndata: [DONE]\n\n")
	}))
	defer server.Close()
	service, err := New(filepath.Join(t.TempDir(), "benchmark.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()
	conn, err := service.SaveConnection("test", server.URL, "test", "", false)
	if err != nil {
		t.Fatal(err)
	}
	run, err := service.StartBenchmark(BenchmarkSpec{
		Name: "Closed loop", ConnectionID: conn.ID, Prompt: "test",
		Levels: []int{1, 2}, Requests: 3, Warmup: 2, MaxTokens: 10, RequestUsage: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	run = waitRun(t, service, run.ID)
	if requests.Load() != 10 || run.Finished != 6 || run.Planned != 6 || len(run.Stages) != 2 {
		t.Fatalf("incorrect benchmark request counts: %d, %+v", requests.Load(), run)
	}
	stage := run.Stages[1]
	if stage.Successful != 3 || stage.UsageSamples != 3 || stage.FirstTextSamples != 3 ||
		stage.WarmupFinished != 2 || stage.WarmupFailed != 0 || stage.OutputTokensPerSecond == nil ||
		stage.FirstTextP95MS == nil || stage.P95MS == nil {
		t.Fatalf("unexpected stage: %+v", stage)
	}
	rows, err := service.StageResults(run.ID, 2, 0, 20)
	if err != nil || len(rows) != 3 || rows[0].Index != 3 || rows[0].Stage != 2 || rows[0].Prompt != "" {
		t.Fatalf("unexpected stage results: %+v, %v", rows, err)
	}
	request, err := service.Result(run.ID, rows[0].Index)
	if err != nil || request.Output != "ok" || request.Prompt != "test" {
		t.Fatalf("unexpected request details: %+v, %v", request, err)
	}
}

func TestBenchmarkWithPartialProviderUsageKeepsRateUnknown(t *testing.T) {
	stats := stageMeasurements{}
	tokens := 2
	stats.observe(Result{Outcome: "success", OutputTokens: &tokens, StageElapsedMS: 500})
	stats.observe(Result{Outcome: "success", StageElapsedMS: 1000})
	stage := stats.summary()
	if stage.OutputTokensPerSecond != nil || stage.UsageSamples != 1 || stage.RequestsPerSecond == nil || *stage.RequestsPerSecond != 2 {
		t.Fatalf("unexpected throughput reporting: %+v", stage)
	}
}
