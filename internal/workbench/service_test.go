package workbench

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/zalando/go-keyring"
)

func TestRemoteHTTPKeyRequiresExplicitConsent(t *testing.T) {
	keyring.MockInit()
	service, err := New(filepath.Join(t.TempDir(), "workbench.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()
	const endpoint = "http://inference.example:8000"
	secret := newID()
	if _, err := service.SaveConnection("remote", endpoint, "model", secret, false); err == nil || err.Error() != "credential_requires_https" {
		t.Fatalf("expected HTTP confirmation, got %v", err)
	}
	saved, err := service.SaveConnection("remote", endpoint, "model", secret, true)
	if err != nil {
		t.Fatal(err)
	}
	records, err := service.Connections()
	if err != nil || len(records) != 1 || !records[0].HasKey || records[0].Endpoint != endpoint+"/v1/chat/completions" {
		t.Fatalf("unexpected saved HTTP connection: %v", err)
	}
	_, conn, err := service.connection(saved.ID)
	if err != nil || conn.Key != secret {
		t.Fatal("could not retrieve the credential")
	}
	if _, err := service.SaveConnection("invalid", endpoint+"?key=invalid", "model", secret, true); err == nil {
		t.Fatal("consent bypassed endpoint validation")
	}
}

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
		if strings.HasPrefix(request.Messages[0].Content, "Pick two") {
			answer = "B"
			if request.Model == "candidate" {
				answer = "maybe"
			}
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
{"id":"green","input":"Say green","expected":"green","subset":"words"}
{"id":"choice","input":"Pick two","expected":"B","choices":["one","two"],"subset":"multiple_choice"}`
	dataset, err := service.ImportDataset("Fixture", "test.jsonl", inputs)
	if err != nil {
		t.Fatal(err)
	}
	run := func(model string) Run {
		t.Helper()
		conn, err := service.SaveConnection(model, endpoint.URL, model, "", false)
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
	if baseline.Correct != 3 || candidate.Correct != 1 || candidate.Scored != 3 || candidate.Errors != 1 {
		t.Fatalf("unexpected run totals: %d, %d", baseline.Correct, candidate.Correct)
	}
	compare, err := service.Compare(baseline.ID, candidate.ID, true, 0, 10)
	if err != nil || compare.Comparable != 3 || compare.Regressions != 2 || len(compare.Pairs) != 2 || compare.Pairs[0].SampleID != "arithmetic" {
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

func TestCancellationReleasesRunSlot(t *testing.T) {
	started := make(chan struct{}, 2)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.Copy(io.Discard, r.Body); err != nil {
			t.Error(err)
			return
		}
		started <- struct{}{}
		select {
		case <-r.Context().Done():
		case <-time.After(5 * time.Second):
			t.Error("in-flight HTTP request was not cancelled")
			w.WriteHeader(http.StatusGatewayTimeout)
		}
	}))
	defer server.Close()
	service, err := New(filepath.Join(t.TempDir(), "cancel.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer service.ServiceShutdown()
	connection, err := service.SaveConnection("test", server.URL, "test", "", false)
	if err != nil {
		t.Fatal(err)
	}
	dataset, err := service.ImportDataset("Fixture", "test.jsonl", `{"input":"x","expected":"y"}`)
	if err != nil {
		t.Fatal(err)
	}
	spec := RunSpec{Name: "Cancel", ConnectionID: connection.ID, DatasetID: dataset.ID, Parallel: 1, MaxTokens: 5}
	for range 2 {
		run, err := service.StartEvaluation(spec)
		if err != nil {
			t.Fatal(err)
		}
		select {
		case <-started:
		case <-time.After(3 * time.Second):
			t.Fatal("request did not start")
		}
		if err := service.Cancel(run.ID); err != nil {
			t.Fatal(err)
		}
		if got := waitRun(t, service, run.ID); got.State != "cancelled" {
			t.Fatalf("unexpected final state: %s", got.State)
		}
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
