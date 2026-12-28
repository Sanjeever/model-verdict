package workbench

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"
)

func TestEvaluationPersistsAndComparesSameSamples(t *testing.T) {
	endpoint := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Model    string `json:"model"`
			Messages []struct {
				Content string `json:"content"`
			} `json:"messages"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		answer := "4"
		if request.Model == "candidate" {
			answer = "8"
		}
		if request.Messages[0].Content == "Say green" {
			answer = "Green"
		}
		if err := json.NewEncoder(w).Encode(map[string]any{
			"model": request.Model, "choices": []any{map[string]any{
				"message": map[string]string{"content": answer}, "finish_reason": "stop",
			}},
		}); err != nil {
			t.Error(err)
		}
	}))
	defer endpoint.Close()
	path := filepath.Join(t.TempDir(), "workbench.db")
	service, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if service != nil {
			service.ServiceShutdown()
		}
	}()
	const inputs = `{"id":"arithmetic","input":"2+2","expected":"4","scorer":"numeric","subset":"math"}
{"id":"green","input":"Say green","expected":"green","subset":"words"}`
	dataset, err := service.ImportDataset("Fixture", "test.jsonl", inputs)
	if err != nil {
		t.Fatal(err)
	}
	run := func(model string) Run {
		t.Helper()
		conn, err := service.SaveConnection(model, endpoint.URL, model, "")
		if err != nil {
			t.Fatal(err)
		}
		job, err := service.StartEvaluation(RunSpec{
			Name: model, ConnectionID: conn.ID, DatasetID: dataset.ID, Limit: 1, Parallel: 2, MaxTokens: 20,
		})
		if err != nil {
			t.Fatal(err)
		}
		return waitRun(t, service, job.ID)
	}
	baseline, candidate := run("baseline"), run("candidate")
	if baseline.Correct != 2 || candidate.Correct != 1 {
		t.Fatalf("unexpected run totals: %d, %d", baseline.Correct, candidate.Correct)
	}
	compare, err := service.Compare(baseline.ID, candidate.ID, true, 0, 10)
	if err != nil || compare.Comparable != 2 || compare.Regressions != 1 || len(compare.Pairs) != 1 || compare.Pairs[0].SampleID != "arithmetic" {
		t.Fatalf("unexpected comparison: %+v, %v", compare, err)
	}
	service.ServiceShutdown()
	service = nil
	reopened, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.ServiceShutdown()
	result, err := reopened.Result(candidate.ID, 0)
	if err != nil || result.Output != "8" || result.Outcome != "incorrect" || result.Expected != "4" {
		t.Fatalf("unexpected restored result: %+v, %v", result, err)
	}
}

func waitRun(t *testing.T, service *Service, id string) Run {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		run, err := service.Run(id)
		if err != nil {
			t.Fatal(err)
		}
		if run.State != "running" {
			return run
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("run did not finish")
	return Run{}
}

func TestDatasetValidationAndScoring(t *testing.T) {
	_, err := parseDataset("duplicate.jsonl", "{\"id\":\"a\",\"input\":\"x\",\"expected\":\"x\"}\n{\"id\":\"a\",\"input\":\"y\",\"expected\":\"y\"}")
	if err == nil {
		t.Fatal("duplicate sample IDs were accepted")
	}
	samples, err := parseDataset("tasks.csv", "question,A,B,answer,subset\nPick two,one,two,B,math\n")
	if err != nil || len(samples) != 1 {
		t.Fatalf("expected one sample: %v, %v", samples, err)
	}
	if _, outcome := evaluateAnswer(samples[0], "Answer: (B)"); outcome != "correct" {
		t.Fatalf("unexpected choice outcome: %s", outcome)
	}
	if value, outcome := evaluateAnswer(Sample{Scorer: "numeric", Expected: "3/2"}, "Result\n#### 1.50"); value != "3/2" || outcome != "correct" {
		t.Fatalf("unexpected numeric mark: %q, %q", value, outcome)
	}
}
