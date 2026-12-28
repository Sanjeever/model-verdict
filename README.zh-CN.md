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

运行 `bin/` 中的可执行文件。运行 `pnpm dev` 可以在浏览器预览前端，桌面构建提供原生接口。
