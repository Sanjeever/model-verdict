import { useState, type ReactNode } from "react";
import { AlertCircle, Download, Plus } from "lucide-react";
import { Desktop, type Connection, type Dataset } from "./bridge";
import { message, status, type Labels } from "./i18n";

export function ErrorNotice({ error, t }: { error: unknown; t: Labels }) {
  if (error === null || error === undefined) return null;
  return <div className="error" role="alert"><AlertCircle size={16} /><span>{message(error, t)}</span></div>;
}

export function ModelField({ connections, initial, showConnections, t }: {
  connections: Connection[]; initial?: string; showConnections: () => void; t: Labels;
}) {
  return <label>{t.connection}{connections.length
    ? <select name="connection" defaultValue={initial ?? connections[0].id} required>
      {connections.map(value => <option key={value.id} value={value.id}>{value.name} · {value.model}</option>)}
    </select>
    : <button className="button" type="button" onClick={showConnections}><Plus size={15} />{t.addConnection}</button>}
  </label>;
}

export function DatasetField({ datasets, selected, select, showDatasets, t }: {
  datasets: Dataset[]; selected: string; select: (id: string) => void; showDatasets: () => void; t: Labels;
}) {
  return <label>{t.dataset}{datasets.length
    ? <select name="dataset" value={selected} onChange={event => select(event.target.value)} required>
      {datasets.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}
    </select>
    : <button className="button" type="button" onClick={showDatasets}><Plus size={15} />{t.importDataset}</button>}
  </label>;
}

export function ExportButton({ id, t }: { id: string; t: Labels }) {
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await Desktop.ExportSummary(id, t.export);
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }
  return <div className="export-action">
    <button className="button" disabled={busy} onClick={() => void save()}><Download size={14} />{t.export}</button>
    <ErrorNotice error={error} t={t} />
  </div>;
}

export function Status({ value, t }: { value: string; t: Labels }) {
  return <span className="status" data-value={value}><span />{status(value, t)}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children}</div>;
}

export function Metric({ label, children }: { label: string; children: ReactNode }) {
  return <div className="metric"><span>{label}</span><strong>{children}</strong></div>;
}

export function Pager({ offset, available, size, change, t }: {
  offset: number; available: number; size: number; change: (offset: number) => void; t: Labels;
}) {
  if (offset === 0 && available <= size) return null;
  return <div className="pager">
    <button className="button" disabled={offset === 0} onClick={() => change(Math.max(0, offset - size))}>{t.prev}</button>
    <span>{offset + 1}–{Math.min(offset + size, available)} / {available}</span>
    <button className="button" disabled={offset + size >= available} onClick={() => change(offset + size)}>{t.next}</button>
  </div>;
}

export function millis(value: number | null | undefined, t: Labels) {
  return typeof value === "number" ? `${value.toFixed(value < 10 ? 1 : 0)} ms` : t.none;
}
