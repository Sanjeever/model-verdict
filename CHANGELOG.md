# Changelog

[简体中文](CHANGELOG.zh-CN.md)

## [Unreleased]

### Changed

- Switch views from the top navigation and choose system, light or dark appearance directly in the title bar.
- Start a quality evaluation or a performance benchmark from the empty workspace. Add missing resources without discarding a draft.
- Save and test a connection in one step, see latency or errors beside the model, and drop JSONL or CSV files into Datasets.
- Inspect results by clicking anywhere in a row. Run history now shows start times, and quality metrics distinguish correct answers from all scored answers.

### Fixed

- Count unparseable model answers in the accuracy denominator and regression comparisons.

### Added

- Connect to remote HTTP model servers with an API key after confirming plain-text transmission for that connection.
- Desktop workspace with English and Simplified Chinese and system, light, and dark appearance modes.
- OpenAI-compatible model connections with operating system credential storage and on-demand connection probes.
- Tray access keeps active work running when the window is hidden, and native JSON export saves summary metrics without raw responses or credentials.
- Closed-loop streaming benchmarks with warm-up, latency and throughput curves, and request inspection.
- Local JSONL and CSV datasets, a versioned GSM8K test preset, and text evaluation with sample-level baseline comparisons.
