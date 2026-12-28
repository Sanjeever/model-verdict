import { useEffect, useRef, useState } from "react";
import { Copy, Square, X } from "lucide-react";
import { Workbench, type Comparison, type Result, type Run, type RunSpec } from "./bridge";
import { ErrorNotice, ExportButton, Metric, Pager, Status, millis } from "./components";
import type { Labels } from "./i18n";

const pageSize = 30;

export function RunView({ run, history, duplicate, refresh, t }: {
  run: Run; history: Run[]; duplicate: (spec: RunSpec) => void; refresh: () => void; t: Labels;
}) {
  const [baseline, setBaseline] = useState("");
  const [changedOnly, setChangedOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Result[]>([]);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [detail, setDetail] = useState<{ index: number; candidate: Result; baseline?: Result } | null>(null);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [cancelling, setCancelling] = useState(false);
  const baselines = history.filter(other => other.id !== run.id && other.kind === run.kind &&
    other.protocol_version === run.protocol_version && other.dataset?.revision === run.dataset?.revision &&
    other.evaluation?.limit === run.evaluation?.limit);
  const baselineRun = baselines.find(value => value.id === baseline);

  useEffect(() => {
    let active = true;
    setError(null);
    if (baseline) {
      void Workbench.Compare(baseline, run.id, changedOnly, offset, pageSize).then(value => {
        if (active) setComparison(value);
      }).catch(error => {
        if (active) setError(error);
      });
    } else {
      void Workbench.Results(run.id, offset, pageSize).then(value => {
        if (active) setRows(value ?? []);
      }).catch(error => {
        if (active) setError(error);
      });
    }
    return () => { active = false; };
  }, [baseline, baselineRun?.finished, baselineRun?.state, changedOnly, offset, run.id, run.finished, run.state]);

  useEffect(() => {
    if (index === null) return;
    let active = true;
    const candidate = Workbench.Result(run.id, index);
    const baselineResult = baseline ? Workbench.Result(baseline, index) : Promise.resolve(undefined);
    void Promise.all([candidate, baselineResult]).then(([candidate, baseline]) => {
      if (active) setDetail({ index, candidate, baseline });
    }).catch(error => { if (active) setDetailError(error); });
    return () => { active = false; };
  }, [baseline, run.id, index]);

  async function cancel() {
    setCancelling(true);
    setActionError(null);
    try {
      await Workbench.Cancel(run.id);
      refresh();
    } catch (error) {
      setActionError(error);
    } finally {
      setCancelling(false);
    }
  }

  function selectIndex(next: number | null) {
    setIndex(next);
    setDetail(null);
    setDetailError(null);
  }

  const compare = baseline ? comparison : null;
  const delta = compare && compare.comparable > 0 ? 100 * (compare.improvements - compare.regressions) / compare.comparable : null;
  const settingsDiffer = compare &&
    (compare.baseline.evaluation?.max_tokens !== run.evaluation?.max_tokens ||
     compare.baseline.evaluation?.temperature !== run.evaluation?.temperature ||
     compare.baseline.evaluation?.parallel !== run.evaluation?.parallel);

  return <section className="run-view">
    <div className="run-heading">
      <div><h2>{run.name}</h2><p className="subtle">{run.connection.name} · {run.connection.model} · {run.dataset?.name}</p></div>
      <div className="actions">
        <Status value={run.state} t={t} />
        {run.state !== "running" && <ExportButton id={run.id} t={t} />}
        {run.state === "running" ?
          <button className="button" onClick={() => void cancel()} disabled={cancelling}><Square size={13} />{t.cancelRun}</button> :
          run.evaluation && <button className="button" onClick={() => run.evaluation && duplicate(run.evaluation)}><Copy size={14} />{t.restoreConfig}</button>}
      </div>
    </div>
    <ErrorNotice error={actionError ?? run.error} t={t} />
    {run.state === "running" && <progress aria-label={t.finished} max={run.planned} value={run.finished} />}
    <div className="panel metric-strip">
      <Metric label={t.score}>{run.scored ? `${(100 * run.correct / run.scored).toFixed(1)}%` : t.none}</Metric>
      <Metric label={t.correctScored}>{run.correct}<small> / {run.scored}</small></Metric>
      <Metric label={t.finished}>{run.finished}<small> / {run.planned}</small></Metric>
      <Metric label={t.errors}>{run.errors}</Metric>
    </div>
    <div className="run-toolbar">
      <h3>{t.samples}</h3>
      {baselines.length > 0 && <label>{t.baseline}<select value={baseline} onChange={event => {
        setBaseline(event.target.value); setComparison(null); setOffset(0); selectIndex(null);
      }}>
        <option value="">{t.select}</option>
        {baselines.map(value => <option key={value.id} value={value.id}>{value.name} · {value.connection.model} · {new Date(value.started_at).toLocaleString()}</option>)}
      </select></label>}
      {baseline && <label className="checkbox"><input type="checkbox" checked={changedOnly} onChange={event => {
        setChangedOnly(event.target.checked); setComparison(null); setOffset(0); selectIndex(null);
      }} />{t.different}</label>}
    </div>
    {settingsDiffer && <p className="note">
      {t.configDiff} · {t.maxTokens} {compare.baseline.evaluation?.max_tokens} → {run.evaluation?.max_tokens}
      {" · "}{t.temperature} {compare.baseline.evaluation?.temperature ?? t.none} → {run.evaluation?.temperature ?? t.none}
      {" · "}{t.parallel} {compare.baseline.evaluation?.parallel} → {run.evaluation?.parallel}
    </p>}
    {compare && <div className="panel metric-strip metric-strip--paired">
      <Metric label={t.pairedDelta}>{delta === null ? t.none : `${delta > 0 ? "+" : ""}${delta.toFixed(1)} pp`}</Metric>
      <Metric label={t.regressions}>{compare.regressions}</Metric>
      <Metric label={t.improvements}>{compare.improvements}</Metric>
      <Metric label={t.paired}>{compare.comparable}</Metric>
    </div>}
    <ErrorNotice error={error} t={t} />
    <div className={`result-layout${index !== null ? " result-layout--detail" : ""}`}>
      <div className="table-wrap panel">
        {!error && <table>
          <thead><tr><th>{t.sample}</th><th>{baseline ? t.baseline : t.result}</th><th>{baseline ? t.candidate : t.elapsed}</th></tr></thead>
          <tbody>
            {baseline ? compare?.pairs?.map(pair => <tr key={pair.index} data-selected={index === pair.index}>
              <td><button className="cell-button" onClick={() => { if (index !== pair.index) selectIndex(pair.index); }}>{pair.sample_id}</button><small>{pair.subset}</small></td>
              <td><Status value={pair.baseline} t={t} /></td><td><Status value={pair.candidate} t={t} /></td>
            </tr>) : rows.map(row => <tr key={row.index} data-selected={index === row.index}>
              <td><button className="cell-button" onClick={() => { if (index !== row.index) selectIndex(row.index); }}>{row.sample_id ?? row.index + 1}</button><small>{row.subset}</small></td>
              <td><Status value={row.outcome} t={t} /></td><td className="mono">{millis(row.latency_ms, t)}</td>
            </tr>)}
            {(baseline ? compare?.pairs?.length === 0 : rows.length === 0) &&
              <tr><td colSpan={3} className="table-empty">{t.noRows}</td></tr>}
          </tbody>
        </table>}
        <Pager t={t} size={pageSize} offset={offset} available={baseline ? compare?.total_pairs ?? 0 : run.finished}
          change={value => { selectIndex(null); setOffset(value); }} />
      </div>
      {index !== null && <Detail key={index} title={t.detail} close={() => selectIndex(null)} error={detailError}
        candidate={detail?.candidate} baseline={detail?.baseline} t={t} />}
    </div>
  </section>;
}

export function Detail({ title, close, error, candidate, baseline, t }: {
  title: string; close: () => void; error?: unknown; candidate?: Result; baseline?: Result; t: Labels;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel.current && getComputedStyle(panel.current).position !== "sticky") {
      panel.current.scrollIntoView({ block: "start" });
    }
  }, []);
  return <aside ref={panel} className="panel detail" onKeyDown={event => { if (event.key === "Escape") close(); }}>
    <div className="detail__heading"><h2>{title}{candidate && <small> · {candidate.sample_id ?? `#${candidate.index + 1}`}</small>}</h2>
      <button className="icon-button" title={t.closeDetail} aria-label={t.closeDetail} onClick={close}><X size={17} /></button>
    </div>
    <ErrorNotice error={error} t={t} />
    {!candidate && !error && <p className="note" role="status">{t.loading}</p>}
    {candidate && <div className="evidence">
      <section><h3>{t.prompt}</h3><pre>{candidate.prompt || t.none}</pre></section>
      {candidate.expected && <section><h3>{t.expected}</h3><pre>{candidate.expected}</pre></section>}
      <div className={baseline ? "evidence__pair" : undefined}>
        {baseline && <Output response={baseline} label={t.baseline} t={t} />}
        <Output response={candidate} label={baseline ? t.candidate : t.actual} t={t} />
      </div>
    </div>}
  </aside>;
}

function Output({ response, label, t }: { response: Result; label: string; t: Labels }) {
  return <section>
    <div className="output-heading"><h3>{label}</h3><Status value={response.outcome} t={t} /></div>
    <pre>{response.output || t.none}</pre>
    <dl className="evidence-fields">
      {response.extracted && <><dt>{t.extracted}</dt><dd>{response.extracted}</dd></>}
      {response.model && <><dt>{t.modelReported}</dt><dd>{response.model}</dd></>}
      {response.finish_reason && <><dt>{t.finishReason}</dt><dd>{response.finish_reason}</dd></>}
      {response.http_status && <><dt>{t.httpStatus}</dt><dd>{response.http_status}</dd></>}
      <dt>{t.elapsed}</dt><dd>{millis(response.latency_ms, t)}</dd>
      <dt>{t.inputTokens}</dt><dd>{response.input_tokens ?? t.none}</dd>
      <dt>{t.outputTokens}</dt><dd>{response.output_tokens ?? t.none}</dd>
    </dl>
    <ErrorNotice error={response.error} t={t} />
  </section>;
}
