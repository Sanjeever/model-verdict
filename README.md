# Model Verdict

[简体中文](README.zh-CN.md)

A local-first desktop workbench for model evaluation and inference benchmarking.

## Build from source

Install Go 1.26 or newer, Node.js, pnpm, and the [Wails platform prerequisites](https://wails.io/).

```sh
pnpm install
pnpm build
pnpm verify
```

Run the executable in `bin/`. On Windows, `pnpm build:windows` produces the GUI executable without a console window. Use `pnpm dev` to preview the frontend in a browser. The native bridge is available in the desktop build. Set `MODEL_VERDICT_DATA_DIR` to give an instance a different workspace directory.

## Run an evaluation

1. Save an OpenAI-compatible model connection using an HTTP or HTTPS base URL or a full Chat Completions URL. An optional test sends a small request. Remote HTTP requires confirmation before saving a key. Use a trusted network because HTTP sends the key, prompts and responses in plain text.
2. Import a JSONL or CSV dataset, or download the [GSM8K test split from OpenAI](https://github.com/openai/grade-school-math). The GSM8K preset uses Model Verdict's own zero-shot prompt and numeric scoring protocol.
3. Start a quality experiment. The default cap is five records per subset. Select a compatible baseline in the result view to inspect changed samples.

Accuracy counts unparseable answers as incorrect and reports them separately. Transport failures remain outside the accuracy denominator and reduce the number of scored samples.

Local JSONL records use `input` and `expected`. Optional fields are `id`, `subset`, `scorer`, and `choices`. The scoring rules are `exact`, `numeric`, and `choice`. Numeric answers can be returned on their own or after a final `####` marker. Choice answers reference ordered options using letters A–Z. CSV accepts `question` and `answer` as aliases and uses columns A, B, and so on for options.

```jsonl
{"id":"math-1","input":"What is 14 divided by 4?","expected":"3.5","scorer":"numeric","subset":"math"}
```

A model receives the effective input prompt. References are used locally for scoring. The workspace stores run metadata and raw responses in SQLite. API keys go to the operating system credential store.

## Benchmark a model endpoint

Create a performance experiment, select a fixed prompt or dataset replay, and enter increasing concurrency levels. Each level has a separate warm-up and measurement budget. Choose a level in the report to inspect its requests, or select a compatible baseline to overlay its curves.

Latency percentiles use successful requests. First text is the first visible content delta in the SSE response. Output tokens per second is available when the endpoint reports usage for all successful requests in a stage.

Closing the window during an active run hides it to the system tray. Reopen the window from the tray and use **Export summary** to save metrics and workload settings. The summary excludes raw prompts, responses, endpoint addresses, and credentials.

## Update desktop bindings

```sh
pnpm --dir frontend build
go run github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0 generate bindings -ts -i -noevents -d frontend/src/bindings
```
