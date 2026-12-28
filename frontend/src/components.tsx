import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { message, status, type Labels } from "./i18n";

export function ErrorNotice({ error, t }: { error: unknown; t: Labels }) {
  if (error === null || error === undefined) return null;
  return <div className="error" role="alert"><AlertCircle size={16} /><span>{message(error, t)}</span></div>;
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
