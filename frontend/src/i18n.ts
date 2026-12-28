import type { Locale } from "./preferences";

export const en = {
  workspace: "Workspace", experiments: "Experiments", datasets: "Datasets", connections: "Model connections",
  settings: "Settings", appearance: "Appearance", language: "Language", system: "Follow system",
  light: "Light", dark: "Dark", minimize: "Minimize", maximize: "Maximize or restore", close: "Close window",
  local: "Local workspace", emptyRuns: "No experiments yet", emptyDatasets: "No datasets yet",
  emptyConnections: "No model connections yet", startHere: "Add a model connection and a dataset to run a quality evaluation.",
  preview: "Open the desktop app to run experiments and access local data.",
  loading: "Loading workspace…", retry: "Reload", newRun: "New experiment",
  runName: "Experiment name", connection: "Model connection", dataset: "Dataset",
  select: "Select…", sampleLimit: "Samples per subset", allSamples: "0 selects all",
  parallel: "Concurrency", maxTokens: "Max output tokens", temperature: "Temperature",
  providerDefault: "Provider default", start: "Start evaluation", cancel: "Cancel",
  finish: "Requests", correct: "Correct", incorrect: "Incorrect", invalid_answer: "Unparseable answer",
  failed: "Failed", cancelled: "Cancelled", interrupted: "Interrupted", completed: "Completed",
  running: "Running", success: "Succeeded", score: "Accuracy", scored: "Scored",
  errors: "Errors", baseline: "Baseline", candidate: "Candidate", different: "Changed only",
  compare: "Compare", compareHint: "Choose a compatible evaluation as the baseline.",
  regressions: "Regressed", improvements: "Improved", paired: "Scored pairs", pairedDelta: "Paired accuracy change",
  sample: "Sample", result: "Result", responses: "Responses", expected: "Reference",
  actual: "Model response", extracted: "Extracted answer", detail: "Sample detail", prompt: "Prompt",
  noRows: "No matching results", closeDetail: "Close detail", elapsed: "Latency",
  finished: "Finished", oldRuns: "Run history", quality: "Quality", configDiff: "Configuration differs",
  chooseRun: "Select an experiment to see its results.", restoreConfig: "Copy configuration",
  save: "Save connection", addConnection: "Add connection", cancelRun: "Stop run",
  name: "Name", endpoint: "Base URL or Chat Completions URL", model: "Model ID", key: "API key",
  optional: "Optional", credentialStored: "Credential saved", probe: "Send test request", probeOK: "Test request succeeded",
  importDataset: "Import dataset", file: "JSONL or CSV file", import: "Import",
  installGSM: "Download GSM8K", samples: "Samples", subsets: "Subsets", source: "Source", license: "License",
  fileHelp: "Required fields: input, expected. Optional: id, subset, scorer, choices.",
  showMore: "Load more", prev: "Previous", next: "Next", advanced: "Generation settings",
  planned: "Planned requests", total: "Total", export: "Export summary", none: "—", details: "Details",
  modelReported: "Reported model", finishReason: "Finish reason", httpStatus: "HTTP status",
  inputTokens: "Input tokens", outputTokens: "Output tokens", providerUsage: "Provider-reported usage",
  errorsByCode: {
    workspace_busy: "A request or experiment is already running.",
    invalid_endpoint: "Enter a valid HTTP or HTTPS model endpoint.",
    credential_requires_https: "Use HTTPS when sending a key to a remote endpoint.",
    invalid_connection: "Enter a connection name and model ID.",
    keyring_unavailable: "The operating system credential store could not be accessed.",
    invalid_dataset_size: "Choose a non-empty dataset of at most 12 MiB and 20,000 samples.",
    invalid_dataset_name: "Enter a dataset name.",
    invalid_dataset_line: "Invalid file record",
    invalid_dataset_row: "Invalid sample or duplicate ID in record",
    invalid_dataset_header: "The dataset header is invalid.",
    invalid_benchmark_dataset: "The downloaded benchmark could not be parsed.",
    dataset_download_failed: "The benchmark download failed.",
    file_read_error: "The dataset file could not be read.",
    invalid_evaluation: "Check the evaluation name, model, dataset, and numeric limits.",
    incompatible_comparison: "These runs used different data revisions, sample limits, or scoring protocols.",
    not_found: "The requested item could not be found.",
    run_not_active: "This run is no longer active.",
    storage_error: "The local workspace could not be read or written.",
    request_timeout: "The endpoint did not respond in time.",
    request_cancelled: "The request was cancelled.",
    transport_error: "The endpoint could not be reached.",
    invalid_response: "The endpoint returned an invalid response.",
    invalid_stream: "The endpoint returned an invalid response stream.",
    incomplete_stream: "The response stream ended before completion.",
    response_too_large: "The response exceeded the local size limit.",
    export_error: "The report could not be saved.",
  },
  unknownError: "The operation failed.",
};

const zh: typeof en = {
  workspace: "工作区", experiments: "实验", datasets: "数据集", connections: "模型连接",
  settings: "设置", appearance: "外观", language: "语言", system: "跟随系统",
  light: "浅色", dark: "深色", minimize: "最小化", maximize: "最大化或还原", close: "关闭窗口",
  local: "本地工作区", emptyRuns: "暂无实验", emptyDatasets: "暂无数据集",
  emptyConnections: "暂无模型连接", startHere: "添加模型连接和数据集后，即可运行质量评测。",
  preview: "打开桌面应用即可运行实验并访问本地数据。",
  loading: "正在加载工作区…", retry: "重新加载", newRun: "新建实验",
  runName: "实验名称", connection: "模型连接", dataset: "数据集",
  select: "请选择…", sampleLimit: "每子集样本数", allSamples: "0 表示全部",
  parallel: "并发数", maxTokens: "输出 token 上限", temperature: "采样温度",
  providerDefault: "服务端默认值", start: "开始评测", cancel: "取消",
  finish: "请求", correct: "正确", incorrect: "错误", invalid_answer: "答案无法解析",
  failed: "失败", cancelled: "已取消", interrupted: "已中断", completed: "已完成",
  running: "运行中", success: "成功", score: "准确率", scored: "已评分",
  errors: "错误", baseline: "基线", candidate: "候选", different: "只看变化",
  compare: "对照", compareHint: "选择口径一致的评测作为基线。",
  regressions: "由对变错", improvements: "由错变对", paired: "有效样本对", pairedDelta: "成对准确率变化",
  sample: "样本", result: "结果", responses: "回答", expected: "参考答案",
  actual: "模型回答", extracted: "提取答案", detail: "样本详情", prompt: "提示词",
  noRows: "没有匹配结果", closeDetail: "关闭详情", elapsed: "延迟",
  finished: "已完成", oldRuns: "运行历史", quality: "质量", configDiff: "运行配置存在差异",
  chooseRun: "选择一条实验以查看结果。", restoreConfig: "复制配置",
  save: "保存连接", addConnection: "添加连接", cancelRun: "停止运行",
  name: "名称", endpoint: "基础 URL 或 Chat Completions URL", model: "模型 ID", key: "API 密钥",
  optional: "可选", credentialStored: "已保存凭据", probe: "发送试连请求", probeOK: "试连请求成功",
  importDataset: "导入数据集", file: "JSONL 或 CSV 文件", import: "导入",
  installGSM: "下载 GSM8K", samples: "样本", subsets: "子集", source: "来源", license: "许可",
  fileHelp: "必填字段为 input、expected。可选字段为 id、subset、scorer、choices。",
  showMore: "加载更多", prev: "上一页", next: "下一页", advanced: "生成设置",
  planned: "计划请求数", total: "合计", export: "导出摘要", none: "—", details: "详情",
  modelReported: "服务端模型标识", finishReason: "结束原因", httpStatus: "HTTP 状态",
  inputTokens: "输入 token", outputTokens: "输出 token", providerUsage: "服务端报告用量",
  errorsByCode: {
    workspace_busy: "已有请求或实验正在运行。",
    invalid_endpoint: "请输入有效的 HTTP 或 HTTPS 模型地址。",
    credential_requires_https: "向远程地址发送密钥时，请使用 HTTPS。",
    invalid_connection: "请输入连接名称和模型 ID。",
    keyring_unavailable: "无法访问操作系统凭据库。",
    invalid_dataset_size: "数据集须非空，最多 12 MiB、20,000 条样本。",
    invalid_dataset_name: "请输入数据集名称。",
    invalid_dataset_line: "文件记录格式有误",
    invalid_dataset_row: "样本无效或 ID 重复，记录",
    invalid_dataset_header: "数据集表头无效。",
    invalid_benchmark_dataset: "无法解析下载的基准数据集。",
    dataset_download_failed: "下载基准数据集失败。",
    file_read_error: "无法读取数据集文件。",
    invalid_evaluation: "请检查评测名称、模型、数据集和数值范围。",
    incompatible_comparison: "数据版本、样本上限或评分协议不同，无法成对比较。",
    not_found: "找不到该项目。",
    run_not_active: "该实验已停止运行。",
    storage_error: "无法读取或写入本地工作区。",
    request_timeout: "模型服务响应超时。",
    request_cancelled: "请求已取消。",
    transport_error: "无法连接模型服务。",
    invalid_response: "模型服务返回了无效响应。",
    invalid_stream: "模型服务返回了无效的响应流。",
    incomplete_stream: "响应流提前结束。",
    response_too_large: "响应超过本地大小上限。",
    export_error: "无法保存报告。",
  },
  unknownError: "操作失败。",
};

export type Labels = typeof en;
export function labels(locale: Locale) {
  return locale === "zh-CN" ? zh : en;
}

export function message(error: unknown, t: Labels) {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const [code, detail] = raw.split(":", 2);
  const codeLabels: Readonly<Partial<Record<string, string>>> = t.errorsByCode;
  const text = codeLabels[code];
  if (text) return detail && /^\d+$/.test(detail) ? `${text} ${detail}` : text;
  if (/^http_\d{3}$/.test(code)) return `HTTP ${code.slice(5)}`;
  return t.unknownError;
}

export function status(value: string, t: Labels) {
  const states: Readonly<Partial<Record<string, string>>> = {
    running: t.running, completed: t.completed, failed: t.failed, cancelled: t.cancelled,
    interrupted: t.interrupted, correct: t.correct, incorrect: t.incorrect, invalid_answer: t.invalid_answer,
    success: t.success,
  };
  return states[value] ?? value;
}
