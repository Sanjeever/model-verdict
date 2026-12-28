import { useState, type FormEvent } from "react";
import { Play } from "lucide-react";
import { Workbench, type Connection, type Dataset, type Run, type RunSpec } from "./bridge";
import { ErrorNotice } from "./components";
import type { Labels } from "./i18n";
import { isDesktop } from "./preferences";

export function EvaluationForm({ connections, datasets, initial, started, close, blocked, t }: {
  connections: Connection[]; datasets: Dataset[]; initial?: RunSpec; started: (run: Run) => void;
  close: () => void; blocked: boolean; t: Labels;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [datasetID, setDatasetID] = useState(initial?.dataset_id ?? datasets[0]?.id ?? "");
  const [limit, setLimit] = useState(initial?.limit ?? 5);
  const dataset = datasets.find(value => value.id === datasetID);
  const count = dataset ? Object.values(dataset.subsets ?? {})
    .reduce<number>((total, value) => total + (limit === 0 ? (value ?? 0) : Math.min(value ?? 0, limit)), 0) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "");
    setBusy(true);
    setError(null);
    try {
      started(await Workbench.StartEvaluation({
        name: value("name"), connection_id: value("connection"), dataset_id: datasetID, limit,
        parallel: Number(value("parallel")), max_tokens: Number(value("tokens")),
        temperature: value("temperature") === "" ? null : Number(value("temperature")),
      }));
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel edit-panel" onSubmit={submit}>
    <h2>{t.quality}</h2>
    <ErrorNotice error={error} t={t} />
    <div className="form-grid">
      <label>{t.runName}<input name="name" required maxLength={160} defaultValue={initial?.name} autoFocus /></label>
      <label>{t.connection}<select name="connection" defaultValue={initial?.connection_id ?? connections[0]?.id ?? ""} required>
        <option value="" disabled>{t.select}</option>
        {connections.map(value => <option key={value.id} value={value.id}>{value.name} · {value.model}</option>)}
      </select></label>
      <label>{t.dataset}<select value={datasetID} onChange={event => setDatasetID(event.target.value)} required>
        <option value="" disabled>{t.select}</option>
        {datasets.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}
      </select></label>
      <label>{t.sampleLimit}<input type="number" min={0} max={20000} value={limit} onChange={event => setLimit(event.target.valueAsNumber || 0)} required /><small>{t.allSamples}</small></label>
    </div>
    <details className="advanced" open={initial ? true : undefined}>
      <summary>{t.advanced}</summary>
      <div className="form-grid">
        <label>{t.parallel}<input name="parallel" type="number" min={1} max={32} defaultValue={initial?.parallel ?? 2} required /></label>
        <label>{t.maxTokens}<input name="tokens" type="number" min={1} max={32768} defaultValue={initial?.max_tokens ?? 512} required /></label>
        <label>{t.temperature}<input name="temperature" type="number" min={0} max={2} step="any" placeholder={t.providerDefault} defaultValue={initial?.temperature ?? ""} /></label>
      </div>
    </details>
    <div className="form-footer">
      <span className="subtle">{t.planned} <strong className="mono">{count.toLocaleString()}</strong></span>
      <div className="actions">
        <button type="button" className="button" onClick={close} disabled={busy}>{t.cancel}</button>
        <button type="submit" className="button button--primary" disabled={blocked || busy || !isDesktop || count === 0 || connections.length === 0}><Play size={15} />{t.start}</button>
      </div>
    </div>
  </form>;
}
