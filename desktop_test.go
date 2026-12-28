package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Sanjeever/model-verdict/internal/workbench"
)

func TestExportSummaryOmitsPrivateInput(t *testing.T) {
	run := workbench.Run{
		ID: "test", Kind: "benchmark", Name: "A comparison",
		Connection: workbench.Connection{Model: "example", Endpoint: "https://private-endpoint.example", HasKey: true},
		Dataset:    &workbench.Dataset{Name: "Example", Revision: "revision", Source: "private-file.jsonl"},
		Benchmark:  &workbench.BenchmarkSpec{Prompt: "private-input", Levels: []int{1}},
		Stages:     []workbench.Stage{{Level: 1, Successful: 1}},
	}
	path := filepath.Join(t.TempDir(), "summary.json")
	if err := writeSummary(path, summaryOf(run)); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	output := string(data)
	if strings.Contains(output, "private-") || strings.Contains(output, "has_key") {
		t.Fatalf("summary exposes private fields: %s", output)
	}
	if !strings.Contains(output, "\"successful\": 1") || !strings.Contains(output, "\"schema_version\": 1") {
		t.Fatalf("summary lacks measured results or schema version: %s", output)
	}
}
