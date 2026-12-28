// Package chat implements the OpenAI-compatible Chat Completions transport.
package chat

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const responseLimit = 4 << 20

type Connection struct {
	// Endpoint is the resolved Chat Completions URL.
	Endpoint string
	// Model is the provider's request model identifier.
	Model string
	// Key is the optional provider credential.
	Key string
}

type Options struct {
	// Stream selects SSE instead of a normal JSON response.
	Stream bool
	// IncludeUsage requests the optional final SSE usage event.
	IncludeUsage bool
	// MaxTokens caps generated completion tokens.
	MaxTokens int
	// Temperature controls sampling when supplied.
	Temperature *float64
}

type Result struct {
	// Text is the provider's visible completion text.
	Text string
	// Model is the identifier reported by the provider.
	Model string
	// FinishReason describes how the completion ended.
	FinishReason string
	// PromptTokens is reported by the provider when available.
	PromptTokens *int
	// OutputTokens is reported by the provider when available.
	OutputTokens *int
	// FirstText is elapsed time until the first visible SSE text delta.
	FirstText *time.Duration
	// Elapsed is elapsed time until completion or failure.
	Elapsed time.Duration
	// HTTPStatus is the upstream HTTP status when headers arrived.
	HTTPStatus int
}

type wireUsage struct {
	// PromptTokens is the provider's input token count.
	PromptTokens *int `json:"prompt_tokens"`
	// CompletionTokens is the provider's output token count.
	CompletionTokens *int `json:"completion_tokens"`
}

type wireMessage struct {
	// Content is a full message or incremental delta.
	Content string `json:"content"`
	// Role is supplied in outgoing messages and some incoming deltas.
	Role string `json:"role,omitempty"`
}

type wireChoice struct {
	// Message holds the non-streamed completion.
	Message wireMessage `json:"message"`
	// Delta holds a streamed increment.
	Delta wireMessage `json:"delta"`
	// FinishReason is returned when generation has ended.
	FinishReason string `json:"finish_reason"`
}

type wireResult struct {
	// Model is the provider-reported model identifier.
	Model string `json:"model"`
	// Choices holds the completion or stream increments.
	Choices []wireChoice `json:"choices"`
	// Usage holds provider-reported token counts when supplied.
	Usage *wireUsage `json:"usage"`
	// Error holds a provider error embedded in a response.
	Error json.RawMessage `json:"error"`
}

// Client sends one completion per request and preserves one measurement per attempt.
type Client struct {
	transport *http.Client
}

func New() *Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.MaxIdleConns = 128
	transport.MaxIdleConnsPerHost = 64
	transport.ResponseHeaderTimeout = 45 * time.Second
	return &Client{transport: &http.Client{
		Transport:     transport,
		Timeout:       120 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

func (c *Client) Close() {
	c.transport.CloseIdleConnections()
}

func Endpoint(raw string, requireRemoteTLS bool) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u == nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" ||
		u.User != nil || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || u.Opaque != "" {
		return "", errors.New("invalid_endpoint")
	}
	host := u.Hostname()
	if requireRemoteTLS && u.Scheme == "http" && !strings.EqualFold(host, "localhost") && !net.ParseIP(host).IsLoopback() {
		return "", errors.New("credential_requires_https")
	}
	path := strings.TrimRight(u.Path, "/")
	if path == "" {
		path = "/v1"
	}
	if !strings.HasSuffix(path, "/chat/completions") {
		path += "/chat/completions"
	}
	u.Path, u.RawPath = path, ""
	return u.String(), nil
}

func (c *Client) Complete(ctx context.Context, conn Connection, prompt string, opts Options) (out Result, err error) {
	body := struct {
		Model       string          `json:"model"`
		Messages    []wireMessage   `json:"messages"`
		MaxTokens   int             `json:"max_tokens"`
		Temperature *float64        `json:"temperature,omitempty"`
		Stream      bool            `json:"stream"`
		StreamOpts  map[string]bool `json:"stream_options,omitempty"`
	}{
		Model: conn.Model, Messages: []wireMessage{{Role: "user", Content: prompt}},
		MaxTokens: opts.MaxTokens, Temperature: opts.Temperature, Stream: opts.Stream,
	}
	if opts.Stream && opts.IncludeUsage {
		body.StreamOpts = map[string]bool{"include_usage": true}
	}
	payload, err := json.Marshal(body)
	if err != nil {
		return out, errors.New("invalid_request")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, conn.Endpoint, bytes.NewReader(payload))
	if err != nil {
		return out, errors.New("invalid_request")
	}
	req.Header.Set("Content-Type", "application/json")
	if opts.Stream {
		req.Header.Set("Accept", "text/event-stream")
	}
	if conn.Key != "" {
		req.Header.Set("Authorization", "Bearer "+conn.Key)
	}
	started := time.Now()
	defer func() { out.Elapsed = time.Since(started) }()
	resp, err := c.transport.Do(req)
	if err != nil {
		return out, transportError(err)
	}
	defer resp.Body.Close()
	out.HTTPStatus = resp.StatusCode
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return out, fmt.Errorf("http_%d", resp.StatusCode)
	}
	if opts.Stream {
		err = consumeStream(resp.Body, started, &out)
		return out, err
	}
	payload, err = io.ReadAll(io.LimitReader(resp.Body, responseLimit+1))
	if err != nil {
		return out, transportError(err)
	}
	if len(payload) > responseLimit {
		return out, errors.New("response_too_large")
	}
	var wire wireResult
	if err := json.Unmarshal(payload, &wire); err != nil {
		return out, errors.New("invalid_response")
	}
	if responseHasError(wire) || len(wire.Choices) == 0 {
		return out, errors.New("invalid_response")
	}
	applyMetadata(&out, wire)
	out.Text = wire.Choices[0].Message.Content
	out.FinishReason = wire.Choices[0].FinishReason
	return out, nil
}

func consumeStream(reader io.Reader, started time.Time, out *Result) error {
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 8192), 1<<20)
	var event, text strings.Builder
	defer func() { out.Text = text.String() }()
	drain := func() (bool, error) {
		if event.Len() == 0 {
			return false, nil
		}
		data := strings.TrimSpace(event.String())
		event.Reset()
		if data == "[DONE]" {
			return true, nil
		}
		var wire wireResult
		if json.Unmarshal([]byte(data), &wire) != nil || responseHasError(wire) {
			return false, errors.New("invalid_stream")
		}
		applyMetadata(out, wire)
		if len(wire.Choices) == 0 {
			return false, nil
		}
		choice := wire.Choices[0]
		if choice.Delta.Content != "" {
			if text.Len()+len(choice.Delta.Content) > responseLimit {
				return false, errors.New("response_too_large")
			}
			if out.FirstText == nil {
				first := time.Since(started)
				out.FirstText = &first
			}
			text.WriteString(choice.Delta.Content)
		}
		if choice.FinishReason != "" {
			out.FinishReason = choice.FinishReason
		}
		return false, nil
	}
	for scanner.Scan() {
		line := scanner.Text()
		if line == "" {
			done, err := drain()
			if err != nil {
				return err
			}
			if done {
				break
			}
		} else if data, ok := strings.CutPrefix(line, "data:"); ok {
			if event.Len()+len(data) > responseLimit {
				return errors.New("response_too_large")
			}
			if event.Len() > 0 {
				event.WriteByte('\n')
			}
			event.WriteString(strings.TrimPrefix(data, " "))
		}
	}
	if err := scanner.Err(); err != nil {
		return transportError(err)
	}
	if _, err := drain(); err != nil {
		return err
	}
	if text.Len() == 0 || out.FinishReason == "" {
		return errors.New("incomplete_stream")
	}
	return nil
}

func responseHasError(wire wireResult) bool {
	return len(wire.Error) > 0 && string(wire.Error) != "null"
}

func applyMetadata(out *Result, wire wireResult) {
	if wire.Model != "" {
		out.Model = wire.Model
	}
	if wire.Usage != nil {
		out.PromptTokens = wire.Usage.PromptTokens
		out.OutputTokens = wire.Usage.CompletionTokens
	}
}

func transportError(err error) error {
	if errors.Is(err, context.Canceled) {
		return errors.New("request_cancelled")
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return errors.New("request_timeout")
	}
	return errors.New("transport_error")
}
