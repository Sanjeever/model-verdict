import { useState, type FormEvent } from "react";
import { ArrowDownToLine, Plus, Radio, Upload } from "lucide-react";
import { Workbench, type Connection, type Dataset } from "./bridge";
import { Empty, ErrorNotice, millis } from "./components";
import { type Labels } from "./i18n";
import { isDesktop } from "./preferences";

export function Connections({ values, changed, t }: {
  values: Connection[]; changed: () => void; t: Labels;
}) {
  const [editing, setEditing] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const remoteHTTP = /^http:\/\//i.test(endpoint) &&
    !/^http:\/\/(localhost|127(?:\.\d{1,3}){3}|\[::1\])(?=[:/]|$)/i.test(endpoint);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [probe, setProbe] = useState<{ id: string; text: string } | null>(null);
  const open = editing || values.length === 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    setError(null);
    setBusy(true);
    try {
      await Workbench.SaveConnection(value("name"), value("endpoint"), value("model"), value("key"), data.has("allowHTTPKey"));
      setEndpoint("");
      setHasKey(false);
      setEditing(false);
      changed();
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  async function sendProbe(value: Connection) {
    setBusy(true);
    setError(null);
    setProbe(null);
    try {
      const result = await Workbench.ProbeConnection(value.id);
      if (result.error) throw new Error(result.error);
      setProbe({ id: value.id, text: millis(result.latency_ms, t) });
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="page-heading"><h1>{t.connections}</h1>
      {!open && <button className="button button--primary" disabled={!isDesktop} onClick={() => setEditing(true)}><Plus size={16} />{t.addConnection}</button>}
    </div>
    <ErrorNotice error={error} t={t} />
    {open && <form className="panel edit-panel" onSubmit={submit}>
      <h2>{t.addConnection}</h2>
      <div className="form-grid">
        <label>{t.name}<input name="name" required maxLength={160} autoComplete="off" /></label>
        <label>{t.model}<input name="model" required autoComplete="off" /></label>
        <label>{t.endpoint}<input name="endpoint" type="url" required placeholder="http://127.0.0.1:11434/v1" autoComplete="off"
          onChange={event => setEndpoint(event.target.value.trim())} /></label>
        <label>{t.key}<input name="key" type="password" placeholder={t.optional} autoComplete="new-password"
          onChange={event => setHasKey(Boolean(event.target.value.trim()))} /></label>
      </div>
      {remoteHTTP && (hasKey
        ? <label className="check-label" key={endpoint}><input type="checkbox" name="allowHTTPKey" required />{t.allowHTTPKey}</label>
        : <p className="subtle">{t.httpWarning}</p>)}
      <div className="actions">
        {values.length > 0 && <button type="button" className="button" onClick={() => {
          setEndpoint(""); setHasKey(false); setEditing(false);
        }}>{t.cancel}</button>}
        <button className="button button--primary" type="submit" disabled={!isDesktop || busy}>{t.save}</button>
      </div>
    </form>}
    {values.length > 0 && <section className="panel data-list" aria-label={t.connections}>
      {values.map(value => <div key={value.id} className="data-row">
        <div className="data-copy"><strong>{value.name}</strong><code>{value.model}</code><small>{value.endpoint}</small></div>
        <div className="data-actions">
          {value.has_key && <span className="subtle">{t.credentialStored}</span>}
          {probe?.id === value.id && <span className="subtle" role="status">{t.probeOK} · {probe.text}</span>}
          <button className="button" disabled={busy} onClick={() => void sendProbe(value)}><Radio size={15} />{t.probe}</button>
        </div>
      </div>)}
    </section>}
  </>;
}

export function Datasets({ values, changed, t }: { values: Dataset[]; changed: () => void; t: Labels }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function perform(action: () => Promise<Dataset>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setEditing(false);
      changed();
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    const name = String(data.get("name") ?? "");
    if (!(file instanceof File) || file.size === 0 || file.size > 12 * 1024 * 1024) {
      setError(new Error("invalid_dataset_size"));
      return;
    }
    void perform(async () => {
      let text: string;
      try { text = await file.text(); } catch { throw new Error("file_read_error"); }
      return Workbench.ImportDataset(name || file.name.replace(/\.[^.]+$/, ""), file.name, text);
    });
  }

  return <>
    <div className="page-heading"><h1>{t.datasets}</h1>
      <div className="actions">
        {!values.some(value => value.id.startsWith("gsm8k-openai-")) &&
          <button className="button" disabled={!isDesktop || busy} onClick={() => void perform(Workbench.InstallGSM8K)}><ArrowDownToLine size={15} />{t.installGSM}</button>}
        <button className="button button--primary" disabled={!isDesktop || editing} onClick={() => setEditing(true)}><Plus size={16} />{t.importDataset}</button>
      </div>
    </div>
    <ErrorNotice error={error} t={t} />
    {editing && <form className="panel edit-panel" onSubmit={submit}>
      <h2>{t.importDataset}</h2>
      <div className="form-grid">
        <label>{t.file}<input name="file" type="file" accept=".jsonl,.csv" required /></label>
        <label>{t.name}<input name="name" maxLength={160} placeholder={t.optional} /></label>
      </div>
      <p className="subtle">{t.fileHelp}</p>
      <div className="actions">
        <button type="button" className="button" onClick={() => setEditing(false)} disabled={busy}>{t.cancel}</button>
        <button type="submit" className="button button--primary" disabled={busy}><Upload size={15} />{t.import}</button>
      </div>
    </form>}
    {values.length === 0 && !editing ? <Empty title={t.emptyDatasets} /> :
      values.length > 0 && <section className="panel data-list" aria-label={t.datasets}>
        {values.map(value => <div key={value.id} className="data-row">
          <div className="data-copy"><strong>{value.name}</strong><small title={value.source}>{value.source}</small></div>
          <div className="data-actions"><span>{value.count.toLocaleString()} {t.samples}</span><span>{Object.keys(value.subsets ?? {}).length} {t.subsets}</span>
            {value.license && <span className="subtle">{value.license}</span>}
          </div>
        </div>)}
      </section>}
  </>;
}
