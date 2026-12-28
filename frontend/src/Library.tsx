import { useState, type FormEvent } from "react";
import { ArrowDownToLine, Box, CheckCircle2, FileSpreadsheet, FileUp, KeyRound, LoaderCircle, Plus, Radio, ShieldAlert, Upload } from "lucide-react";
import { Workbench, type Connection, type Dataset } from "./bridge";
import { ErrorNotice, millis } from "./components";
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
  const [probing, setProbing] = useState("");
  const [probe, setProbe] = useState<{ id: string; text?: string; error?: unknown } | null>(null);
  const open = editing || values.length === 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const test = event.nativeEvent instanceof SubmitEvent && event.nativeEvent.submitter?.getAttribute("name") === "test";
    const value = (name: string) => String(data.get(name) ?? "");
    setError(null);
    setBusy(true);
    try {
      const saved = await Workbench.SaveConnection(value("name"), value("endpoint"), value("model"), value("key"), data.has("allowHTTPKey"));
      form.reset();
      setEndpoint("");
      setHasKey(false);
      setEditing(false);
      changed();
      if (test) await sendProbe(saved);
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  async function sendProbe(value: Connection) {
    setProbing(value.id);
    setProbe(null);
    try {
      const result = await Workbench.ProbeConnection(value.id);
      if (result.error) throw new Error(result.error);
      setProbe({ id: value.id, text: millis(result.latency_ms, t) });
    } catch (error) {
      setProbe({ id: value.id, error });
    } finally {
      setProbing("");
    }
  }

  return <>
    <div className="page-heading"><h1>{t.connections}</h1>
      {!open && <button className="button button--primary" disabled={!isDesktop} onClick={() => setEditing(true)}><Plus size={16} />{t.addConnection}</button>}
    </div>
    {open && <form className="panel edit-panel" onSubmit={submit}>
      <div className="resource-title"><Box size={20} /><h2>{t.addConnection}</h2></div>
      <div className="form-grid">
        <label>{t.name}<input name="name" required maxLength={160} placeholder={t.connectionExample} autoComplete="off" /></label>
        <label>{t.model}<input name="model" required maxLength={512} placeholder="qwen3:8b" autoComplete="off" spellCheck={false} /></label>
        <label>{t.endpoint}<input name="endpoint" type="url" required placeholder="http://127.0.0.1:11434/v1" autoComplete="off"
          onChange={event => setEndpoint(event.target.value.trim())} /></label>
        <label>{t.key}<input name="key" type="password" placeholder={t.optional} autoComplete="new-password"
          onChange={event => setHasKey(Boolean(event.target.value.trim()))} /></label>
      </div>
      {remoteHTTP && <div className="transport-warning"><ShieldAlert size={17} />{hasKey
        ? <label key={endpoint}><input type="checkbox" name="allowHTTPKey" required />{t.allowHTTPKey}</label>
        : <p>{t.httpWarning}</p>}</div>}
      <ErrorNotice error={error} t={t} />
      <div className="form-footer">
        <span className="subtle">OpenAI Chat Completions</span>
        <div className="actions">
          {values.length > 0 && <button type="button" className="button" disabled={busy} onClick={() => {
            setEndpoint(""); setHasKey(false); setEditing(false); setError(null);
          }}>{t.cancel}</button>}
          <button className="button" type="submit" disabled={!isDesktop || busy}>{t.save}</button>
          <button className="button button--primary" type="submit" name="test" disabled={!isDesktop || busy || !!probing}>
            <Radio size={16} />{t.saveAndTest}</button>
        </div>
      </div>
    </form>}
    {values.length > 0 && <section className="panel data-list" aria-label={t.connections}>
      {values.map(value => <div key={value.id} className="data-row">
        <Box size={20} />
        <div className="data-copy"><strong>{value.name}</strong><code>{value.model}</code><small title={value.endpoint}>{value.endpoint}</small>
          {probe?.id === value.id && <ErrorNotice error={probe.error} t={t} />}</div>
        <div className="data-actions">
          {value.has_key && <KeyRound size={15} aria-label={t.credentialStored}><title>{t.credentialStored}</title></KeyRound>}
          {probe?.id === value.id && probe.text && <span className="probe-result" role="status">
            <CheckCircle2 size={15} />{t.probeOK} · {probe.text}</span>}
          <button className="button" disabled={busy || !!probing} onClick={() => void sendProbe(value)}>
            {probing === value.id ? <LoaderCircle className="spinner" size={15} /> : <Radio size={15} />}{t.probe}</button>
        </div>
      </div>)}
    </section>}
  </>;
}

export function Datasets({ values, changed, t }: { values: Dataset[]; changed: () => void; t: Labels }) {
  const [editing, setEditing] = useState(false);
  const [file, setFile] = useState<File>();
  const [dragging, setDragging] = useState(false);
  const open = editing || values.length === 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function perform(action: () => Promise<Dataset>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setFile(undefined);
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
        {!file && !values.some(value => value.id.startsWith("gsm8k-openai-")) &&
          <button className="button" disabled={!isDesktop || busy} onClick={() => void perform(Workbench.InstallGSM8K)}>
            {busy ? <LoaderCircle className="spinner" size={15} /> : <ArrowDownToLine size={15} />}{t.installGSM}</button>}
        {!open && <button className="button button--primary" disabled={busy} onClick={() => setEditing(true)}><Plus size={16} />{t.importDataset}</button>}
      </div>
    </div>
    <ErrorNotice error={error} t={t} />
    {open && <form className="panel edit-panel" onSubmit={submit}>
      <label className="dropzone" data-dragging={dragging}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (!busy && event.dataTransfer.files.length) {
            setFile(event.dataTransfer.files[0]);
            setError(null);
          }
        }}>
        <input type="file" accept=".jsonl,.csv" aria-label={t.file} disabled={busy} onChange={event => {
          if (event.target.files?.length) setFile(event.target.files[0]);
          setError(null);
        }} />
        {file ? <FileSpreadsheet size={26} /> : <FileUp size={26} />}
        <strong>{file?.name ?? t.dropFile}</strong><span className="subtle">JSONL · CSV · 12 MiB</span>
      </label>
      {file && <label className="input-label">{t.name}<input name="name" maxLength={160} placeholder={file.name.replace(/\.[^.]+$/, "")} /></label>}
      <div className="form-footer">
        <span className="subtle">{t.fileHelp}</span>
        <div className="actions">
          {(editing || file) && <button type="reset" className="button" disabled={busy} onClick={() => {
            setFile(undefined); setEditing(false); setError(null);
          }}>{t.cancel}</button>}
          <button type="submit" className="button button--primary" disabled={!isDesktop || busy || !file}><Upload size={15} />{t.import}</button>
        </div>
      </div>
    </form>}
    {values.length > 0 && <section className="panel data-list" aria-label={t.datasets}>
        {values.map(value => <div key={value.id} className="data-row">
          <FileSpreadsheet size={20} />
          <div className="data-copy"><strong>{value.name}</strong><small title={value.source}>{value.source}</small></div>
          <div className="data-actions"><span>{value.count.toLocaleString()} {t.samples}</span><span>{Object.keys(value.subsets ?? {}).length} {t.subsets}</span>
            {value.license && <span className="subtle">{value.license}</span>}
          </div>
        </div>)}
      </section>}
  </>;
}
