# Model Verdict

- The Go application and React frontend live in this repository. Keep the desktop bridge thin and keep execution independent of window state.
- Build from the root with `pnpm build` and verify with `pnpm verify`. Use `pnpm dev` for a frontend preview.
- Use English and Simplified Chinese for user-visible content. Keep responses and user-supplied text in their original language.
- Keep API credentials in the operating system credential store and out of exports, logs, fixtures, and configuration.
- Use isolated workspaces and loopback test servers for automated tests. Put development artifacts in `.tmp/`.
- Record user-facing changes in both changelogs.
