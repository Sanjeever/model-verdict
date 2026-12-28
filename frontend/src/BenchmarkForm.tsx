import { useState, type FormEvent } from "react";
import { Play } from "lucide-react";
import { Workbench, type BenchmarkSpec, type Connection, type Dataset, type Run } from "./bridge";
import { ErrorNotice } from "./components";
import type { Labels } from "./i18n";
import { isDesktop } from "./preferences";

export function BenchmarkForm({ connections, datasets, initial, started, close, blocked, t }: {
  connections: Connection[]; datasets: Dataset[]; initial?: BenchmarkSpec; started: (run: Run) => void;
  close: () => void; blocked: boolean; t: Labels;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [replay, setReplay] = useState(Boolean(initial?.dataset_id));
  const [levels, setLevels] = useState(initial?.levels?.join(", ") ?? "1, 2, 4, 8");
  const [requests, setRequests] = useState(initial?.requests ?? 30);
  const [warmup, setWarmup] = useState(initial?.warmup ?? 2);
  const parsed = levels.split(/[，,]/).map(value => /^\s*\d+\s*$/.test(value) ? Number(value) : NaN);
  const valid = parsed.length <= 12 && parsed.every((value, i) => value >= 1 && value <= 64 &&
    value <= requests && (i === 0 || value > parsed[i - 1]));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    setBusy(true);
    setError(null);
    try {
      started(await Workbench.StartBenchmark({
        name: value("name"), connection_id: value("model"), prompt: replay ? "" : value("prompt"),
        dataset_id: replay ? value("dataset") : "", levels: parsed, requests, warmup,
        max_tokens: Number(value("tokens")), request_usage: data.has("usage"),
      }));
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel edit-panel" onSubmit={submit}>
    <h2>{t.closedLoop}</h2>
    <ErrorNotice error={error} t={t} />
    <div className="form-grid">
      <label>{t.runName}<input name="name" required maxLength={160} defaultValue={initial?.name} autoFocus /></label>
      <label>{t.connection}<select name="model" defaultValue={initial?.connection_id ?? connections[0]?.id ?? ""} required>
        <option value="" disabled>{t.select}</option>
        {connections.map(value => <option key={value.id} value={value.id}>{value.name} · {value.model}</option>)}
      </select></label>
      <label>{t.levels}<input value={levels} onChange={event => setLevels(event.target.value)} aria-invalid={!valid} required />
        {!valid && <small className="invalid-field">{t.errorsByCode.invalid_benchmark_levels}</small>}</label>
      <label>{t.requestsPerLevel}<input type="number" min={1} max={2000} value={requests}
        onChange={event => setRequests(event.target.valueAsNumber || 0)} required /></label>
      <label>{t.warmupPerLevel}<input type="number" min={0} max={200} value={warmup}
        onChange={event => setWarmup(event.target.valueAsNumber || 0)} required /></label>
      <label>{t.maxTokens}<input name="tokens" type="number" min={1} max={32768} defaultValue={initial?.max_tokens ?? 128} required /></label>
    </div>
    <div className="form-grid">
      <label>{t.workload}<select value={replay ? "dataset" : "fixed"} onChange={event => setReplay(event.target.value === "dataset")}>
        <option value="fixed">{t.fixedPrompt}</option><option value="dataset">{t.replay}</option>
      </select></label>
      {replay && <label>{t.dataset}<select name="dataset" defaultValue={initial?.dataset_id || datasets[0]?.id || ""} required>
        <option value="" disabled>{t.select}</option>{datasets.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}
      </select></label>}
    </div>
    {!replay && <label className="input-label">{t.prompt}<textarea name="prompt" rows={3} maxLength={64000} required defaultValue={initial?.prompt} /></label>}
    <label className="check-label"><input name="usage" type="checkbox" defaultChecked={initial?.request_usage ?? true} />{t.includeUsage}</label>
    <div className="form-footer">
      <span className="subtle">{t.planned} <strong className="mono">{valid ? (requests * parsed.length).toLocaleString() : t.none}</strong>
        {" · "}{t.warmup} <strong className="mono">{valid ? (warmup * parsed.length).toLocaleString() : t.none}</strong></span>
      <div className="actions">
        <button type="button" className="button" onClick={close} disabled={busy}>{t.cancel}</button>
        <button type="submit" className="button button--primary" disabled={!valid || blocked || busy || !isDesktop || connections.length === 0 || (replay && datasets.length === 0)}>
          <Play size={15} />{t.startBenchmark}
        </button>
      </div>
    </div>
  </form>;
}
