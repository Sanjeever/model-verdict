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

Run the executable in `bin/`. Use `pnpm dev` to preview the frontend in a browser. The native bridge is available in the desktop build.
