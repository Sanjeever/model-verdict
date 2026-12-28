# Model Verdict

[English](README.md)

用于模型评测和推理性能测试的本地桌面工作台。

## 源码构建

安装 Go 1.26 或更高版本、Node.js、pnpm 和 [Wails 平台依赖](https://wails.io/)。

```sh
pnpm install
pnpm build
pnpm verify
```

运行 `bin/` 中的可执行文件。Windows 可使用 `pnpm build:windows` 构建无控制台窗口的桌面程序。运行 `pnpm dev` 可以在浏览器预览前端，桌面构建提供原生接口。通过 `MODEL_VERDICT_DATA_DIR` 可指定其他工作区目录。

## 运行评测

1. 保存 OpenAI 兼容模型连接，可填 HTTP 或 HTTPS 基础 URL 或完整的 Chat Completions URL。试连会发送一条小请求。远程 HTTP 连接保存密钥前需要确认。HTTP 会明文传输密钥、提示词和回答，请在可信网络中使用。
2. 导入 JSONL 或 CSV，或下载 [OpenAI 发布的 GSM8K 测试集](https://github.com/openai/grade-school-math)。GSM8K 预设使用本项目的零样本提示词与数字评分协议。
3. 创建质量实验，默认每个子集抽取前 5 条。运行后可在结果页选择口径一致的基线，检查发生变化的样本。

无法解析的回答计为错误，并单独显示。接口请求失败会减少已评分样本数。

本地 JSONL 必须提供 `input` 和 `expected`，还可以提供 `id`、`subset`、`scorer` 和 `choices`。评分规则支持 `exact`、`numeric` 和 `choice`。数字答案可以单独返回，也可放在末尾的 `####` 标记后。选择题使用 A–Z 表示按顺序排列的选项。CSV 支持 `question` 和 `answer` 作为字段别名，选项使用 A、B 等列。

```jsonl
{"id":"math-1","input":"14 除以 4 等于多少？","expected":"3.5","scorer":"numeric","subset":"math"}
```

模型服务接收实际生成的提示词，参考答案用于本地评分。运行元数据和原始回答保存在 SQLite 中，API 密钥保存在操作系统凭据库。

## 压测模型服务

创建性能实验，选择固定提示词或数据集回放，输入递增的并发档位。每档分别计算预热和正式测量的请求额度。结果页可以选择档位查看请求明细，也可以叠加口径一致的基线曲线。

延迟百分位基于成功请求计算。首段文本时间由 SSE 流中首个可见内容确定。某档所有成功请求均有服务端用量时，才提供输出 token 吞吐。

运行中关闭窗口时，应用会退到系统托盘并继续执行。可从托盘恢复窗口，并用「导出摘要」保存指标和工作负载设置。摘要不含原始提示词、回答、模型服务地址和凭据。

## 更新桌面绑定

```sh
pnpm --dir frontend build
go run github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0 generate bindings -ts -i -noevents -d frontend/src/bindings
```
