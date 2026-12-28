package chat

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCompleteStreamMeasuresVisibleContentAndFinalUsage(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/chat/completions" || r.Header.Get("Authorization") != "Bearer test-key" {
			t.Error("request reached wrong path or omitted credential")
		}
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\"}}]}\r\n\r\n")
		fmt.Fprint(w, "data: {\"model\":\"served-model\",\"choices\":[{\"delta\":{\"content\":\"hello\"}}]}\n\n")
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\n")
		fmt.Fprint(w, "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":4,\"completion_tokens\":1}}\n\n")
		fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer server.Close()
	endpoint, err := Endpoint(server.URL, true)
	if err != nil {
		t.Fatal(err)
	}
	client := New()
	defer client.Close()
	out, err := client.Complete(context.Background(), Connection{endpoint, "model", "test-key"}, "test", Options{Stream: true, MaxTokens: 10})
	if err != nil {
		t.Fatal(err)
	}
	if out.Text != "hello" || out.FirstText == nil || out.Elapsed < *out.FirstText ||
		out.OutputTokens == nil || *out.OutputTokens != 1 || out.Model != "served-model" {
		t.Fatalf("unexpected response: %+v", out)
	}
}

func TestEndpointRejectsCredentialsOnPlainRemoteHTTP(t *testing.T) {
	if _, err := Endpoint("http://example.com/v1", true); err == nil {
		t.Fatal("accepted an authenticated remote HTTP endpoint")
	}
	if got, err := Endpoint("https://example.com/custom/chat/completions/", true); err != nil || got != "https://example.com/custom/chat/completions" {
		t.Fatalf("unexpected endpoint: %s, %v", got, err)
	}
}

func TestInterruptedStreamKeepsPartialTextWithoutInventingUsage(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"partial\"}}]}\n\n")
	}))
	defer server.Close()
	client := New()
	defer client.Close()
	out, err := client.Complete(context.Background(), Connection{Endpoint: server.URL}, "test", Options{Stream: true, MaxTokens: 10})
	if err == nil || err.Error() != "incomplete_stream" || out.Text != "partial" || out.OutputTokens != nil {
		t.Fatalf("unexpected interrupted result: %+v, %v", out, err)
	}
}
