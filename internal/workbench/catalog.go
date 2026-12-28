package workbench

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	gsmID     = "gsm8k-openai-b0bb162"
	gsmSource = "https://raw.githubusercontent.com/openai/grade-school-math/b0bb162abedc65e1fdd8e93ed090fd7598ee68bc/grade_school_math/data/test.jsonl"
)

// InstallGSM8K imports the official test split at a pinned source revision.
func (s *Service) InstallGSM8K(ctx context.Context) (Dataset, error) {
	existing, err := decodeRow[Dataset](s.db.QueryRow("SELECT metadata_json FROM datasets WHERE id=?", gsmID))
	if err == nil {
		return existing, nil
	}
	if err.Error() != "not_found" {
		return Dataset{}, storeError(err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, gsmSource, nil)
	if err != nil {
		return Dataset{}, errors.New("dataset_download_failed")
	}
	client := &http.Client{Timeout: 30 * time.Second}
	response, err := client.Do(req)
	if err != nil {
		return Dataset{}, errors.New("dataset_download_failed")
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return Dataset{}, errors.New("dataset_download_failed")
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, maxImportBytes+1))
	if err != nil || len(data) == 0 || len(data) > maxImportBytes {
		return Dataset{}, errors.New("dataset_download_failed")
	}
	samples, err := parseGSM8K(string(data))
	if err != nil {
		return Dataset{}, err
	}
	return s.saveDataset(Dataset{
		ID: gsmID, Name: "GSM8K", Source: gsmSource, Revision: revision(string(data)),
		License: "MIT", Count: len(samples), Subsets: map[string]int{},
	}, samples)
}

func parseGSM8K(data string) ([]Sample, error) {
	scanner := bufio.NewScanner(strings.NewReader(data))
	scanner.Buffer(make([]byte, 8192), maxImportBytes)
	var normalized strings.Builder
	encoder := json.NewEncoder(&normalized)
	for scanner.Scan() {
		var row struct {
			Question string `json:"question"`
			Answer   string `json:"answer"`
		}
		if json.Unmarshal(scanner.Bytes(), &row) != nil {
			return nil, errors.New("invalid_benchmark_dataset")
		}
		i := strings.LastIndex(row.Answer, "####")
		if i < 0 {
			return nil, errors.New("invalid_benchmark_dataset")
		}
		if err := encoder.Encode(Sample{Input: row.Question, Expected: row.Answer[i+4:], Scorer: "numeric", Subset: "test"}); err != nil {
			return nil, err
		}
	}
	if scanner.Err() != nil {
		return nil, errors.New("invalid_benchmark_dataset")
	}
	return parseDataset("gsm8k.jsonl", normalized.String())
}
