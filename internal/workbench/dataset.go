package workbench

import (
	"bufio"
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"regexp"
	"strconv"
	"strings"
)

const (
	maxImportBytes    = 12 << 20
	maxSamples        = 20000
	evaluationVersion = "text-v1"
)

var numberPattern = regexp.MustCompile(`^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)(?:/\d+)?$`)
var choicePattern = regexp.MustCompile(`(?i)^(?:answer\s*:\s*)?\(?([A-Z])\)?[.)]?$`)

func parseDataset(source, data string) ([]Sample, error) {
	if len(data) == 0 || len(data) > maxImportBytes {
		return nil, errors.New("invalid_dataset_size")
	}
	data = strings.TrimPrefix(data, "\uFEFF")
	var samples []Sample
	var err error
	if strings.HasSuffix(strings.ToLower(source), ".csv") {
		samples, err = readCSV(strings.NewReader(data))
	} else {
		samples, err = readJSONL(strings.NewReader(data))
	}
	if err != nil {
		return nil, err
	}
	if len(samples) == 0 {
		return nil, errors.New("invalid_dataset_size")
	}
	ids := make(map[string]bool, len(samples))
	for i := range samples {
		sample := &samples[i]
		sample.ID = strings.TrimSpace(sample.ID)
		if sample.ID == "" {
			sample.ID = strconv.Itoa(i + 1)
		}
		sample.Subset = strings.TrimSpace(sample.Subset)
		if sample.Subset == "" {
			sample.Subset = "default"
		}
		sample.Scorer = strings.TrimSpace(sample.Scorer)
		sample.Expected = strings.TrimSpace(sample.Expected)
		if sample.Scorer == "" {
			if len(sample.Choices) > 0 {
				sample.Scorer = "choice"
			} else {
				sample.Scorer = "exact"
			}
		}
		if ids[sample.ID] || strings.TrimSpace(sample.Input) == "" || sample.Expected == "" || !validReference(*sample) {
			return nil, fmt.Errorf("invalid_dataset_row:%d", i+1)
		}
		ids[sample.ID] = true
	}
	return samples, nil
}

func readJSONL(reader io.Reader) ([]Sample, error) {
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 8192), maxImportBytes)
	samples := []Sample{}
	for line := 1; scanner.Scan(); line++ {
		if len(strings.TrimSpace(scanner.Text())) == 0 {
			continue
		}
		var sample Sample
		if json.Unmarshal(scanner.Bytes(), &sample) != nil {
			return nil, fmt.Errorf("invalid_dataset_line:%d", line)
		}
		samples = append(samples, sample)
		if len(samples) > maxSamples {
			return nil, errors.New("invalid_dataset_size")
		}
	}
	if scanner.Err() != nil {
		return nil, errors.New("invalid_dataset_size")
	}
	return samples, nil
}

func readCSV(reader io.Reader) ([]Sample, error) {
	parser := csv.NewReader(reader)
	headers, err := parser.Read()
	if err != nil {
		return nil, errors.New("invalid_dataset_header")
	}
	columns := make(map[string]int, len(headers))
	for i, header := range headers {
		columns[strings.ToLower(strings.TrimSpace(header))] = i
	}
	pick := func(row []string, names ...string) string {
		for _, name := range names {
			if i, ok := columns[name]; ok {
				return row[i]
			}
		}
		return ""
	}
	samples := []Sample{}
	for line := 2; ; line++ {
		row, err := parser.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("invalid_dataset_line:%d", line)
		}
		m := Sample{
			ID: pick(row, "id"), Input: pick(row, "input", "question"),
			Expected: pick(row, "expected", "answer"), Scorer: pick(row, "scorer"), Subset: pick(row, "subset"),
		}
		for letter := 'a'; letter <= 'z'; letter++ {
			choice := pick(row, string(letter))
			if choice == "" {
				break
			}
			m.Choices = append(m.Choices, choice)
		}
		samples = append(samples, m)
		if len(samples) > maxSamples {
			return nil, errors.New("invalid_dataset_size")
		}
	}
	return samples, nil
}

func validReference(sample Sample) bool {
	switch sample.Scorer {
	case "exact":
		return len(sample.Choices) == 0
	case "numeric":
		return len(sample.Choices) == 0 && numeric(sample.Expected) != nil
	case "choice":
		answer := strings.ToUpper(sample.Expected)
		return len(sample.Choices) >= 2 && len(sample.Choices) <= 26 &&
			len(answer) == 1 && answer[0] >= 'A' && int(answer[0]-'A') < len(sample.Choices)
	default:
		return false
	}
}

func effectivePrompt(sample Sample) string {
	switch sample.Scorer {
	case "numeric":
		return sample.Input + "\nPlace the final numeric answer after #### on the last line."
	case "choice":
		var prompt strings.Builder
		prompt.WriteString(sample.Input)
		for i, option := range sample.Choices {
			fmt.Fprintf(&prompt, "\n%c. %s", 'A'+i, option)
		}
		prompt.WriteString("\nReply with the letter of the correct option.")
		return prompt.String()
	default:
		return sample.Input
	}
}

func evaluateAnswer(sample Sample, output string) (string, string) {
	output = strings.TrimSpace(output)
	if output == "" {
		return "", "invalid_answer"
	}
	switch sample.Scorer {
	case "numeric":
		if i := strings.LastIndex(output, "####"); i >= 0 {
			output = strings.TrimSpace(output[i+4:])
		}
		extracted := numeric(output)
		if extracted == nil {
			return "", "invalid_answer"
		}
		return extracted.RatString(), grade(extracted.Cmp(numeric(sample.Expected)) == 0)
	case "choice":
		match := choicePattern.FindStringSubmatch(output)
		if match == nil {
			return "", "invalid_answer"
		}
		letter := strings.ToUpper(match[1])
		if int(letter[0]-'A') >= len(sample.Choices) {
			return "", "invalid_answer"
		}
		return letter, grade(strings.EqualFold(letter, sample.Expected))
	default:
		output = normalizeExact(output)
		return output, grade(output == normalizeExact(sample.Expected))
	}
}

func normalizeExact(text string) string {
	return strings.ToLower(strings.Join(strings.Fields(text), " "))
}

func numeric(raw string) *big.Rat {
	if !numberPattern.MatchString(raw) {
		return nil
	}
	n, _ := new(big.Rat).SetString(strings.ReplaceAll(raw, ",", ""))
	return n
}

func grade(correct bool) string {
	if correct {
		return "correct"
	}
	return "incorrect"
}

func revision(data string) string {
	value := sha256.Sum256([]byte(data))
	return hex.EncodeToString(value[:])
}

func selectSamples(samples []Sample, limit int) []Sample {
	if limit == 0 {
		return samples
	}
	selected := make([]Sample, 0, min(len(samples), limit))
	counts := map[string]int{}
	for _, sample := range samples {
		if counts[sample.Subset] < limit {
			selected = append(selected, sample)
			counts[sample.Subset]++
		}
	}
	return selected
}
