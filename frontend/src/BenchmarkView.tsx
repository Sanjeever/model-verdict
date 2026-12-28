import { lazy, Suspense, useEffect, useState } from "react";
import { Copy, Square } from "lucide-react";
import { Workbench, type BenchmarkSpec, type Result, type Run, type Stage } from "./bridge";
import { ErrorNotice, ExportButton, Metric, Pager, Status, millis } from "./components";
import { Detail } from "./RunView";
import type { Labels } from "./i18n";

const Chart = lazy(() => import("./PerfChart"));
const size = 30;

function compatible(a: Run, b: Run) {
  const one = a.benchmark;
  const two = b.benchmark;
  return a.id !== b.id && one && two && a.protocol_version === b.protocol_version && a.dataset?.revision === b.dataset?.revision &&
    one.prompt === two.prompt && one.requests === two.requests && one.warmup === two.warmup &&
    one.max_tokens === two.max_tokens && one.request_usage === two.request_usage &&
    one.levels?.join(",") === two.levels?.join(",");
}

export function BenchmarkView({ run, history, duplicate, refresh, t }: {
  run: Run; history: Run[]; duplicate: (spec: BenchmarkSpec) => void; refresh: () => void; t: Labels;
}) {
  const [baselineID, setBaseline] = useState("");
  const [level, setLevel] = useState<number>();
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Result[]>([]);
  const [detail, setDetail] = useState<Result | null>(null);
  const [index, setIndex] = useState<number>();
  const [error, setError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [cancelling, setCancelling] = useState(false);
  const stages = run.stages ?? [];
  const stage = stages.find(value => value.level === level) ?? stages[0];
  const shownLevel = stage?.level;
  const otherRuns = history.filter(value => compatible(value, run));
  const baseline = otherRuns.find(value => value.id === baselineID);
  const levels = run.benchmark?.levels ?? [];

  useEffect(() => {
    if (shownLevel === undefined) return;
    let active = true;
    setError(null);
    void Workbench.StageResults(run.id, shownLevel, offset, size).then(value => {
      if (active) setRows(value ?? []);
    }).catch(error => { if (active) setError(error); });
    return () => { active = false; };
  }, [run.id, shownLevel, offset, stage?.finished]);

  useEffect(() => {
    if (index === undefined) return;
    let active = true;
    setActionError(null);
    void Workbench.Result(run.id, index).then(value => {
      if (active) setDetail(value);
    }).catch(error => { if (active) setActionError(error); });
    return () => { active = false; };
  }, [index, run.id]);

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

  function values(run: Run, key: "requests_per_second" | "p95_ms") {
    return levels.map(level => run.stages?.find(stage => stage.level === level)?.[key]);
  }

  const latency = [{ name: t.candidate, values: values(run, "p95_ms") }];
  const throughput = [{ name: t.candidate, values: values(run, "requests_per_second") }];
  const success = stages.reduce((sum, value) => sum + value.successful, 0);
  const observed = stages.reduce((sum, value) => sum + value.finished, 0);
  const warmupFailures = stages.reduce((sum, value) => sum + value.warmup_failed, 0);

  return <section className="run-view">
    <div className="run-heading">
      <div><h2>{run.name}</h2><p className="subtle">{run.connection.name} · {run.connection.model} · {run.dataset?.name ?? t.fixedPrompt}</p></div>
      <div className="actions">
        <Status value={run.state} t={t} />
        {run.state !== "running" && <ExportButton id={run.id} t={t} />}
        {run.state === "running" ?
          <button className="button" disabled={cancelling} onClick={() => void cancel()}><Square size={13} />{t.cancelRun}</button> :
          run.benchmark && <button className="button" onClick={() => run.benchmark && duplicate(run.benchmark)}><Copy size={14} />{t.restoreConfig}</button>}
      </div>
    </div>
    <ErrorNotice error={actionError ?? run.error} t={t} />
    {run.state === "running" && <progress aria-label={t.finished} value={run.finished} max={run.planned} />}
    <div className="panel metric-strip">
      <Metric label={t.successRate}>{observed ? `${(100 * success / observed).toFixed(1)}%` : t.none}</Metric>
      <Metric label={t.finished}>{run.finished}<small> / {run.planned}</small></Metric>
      <Metric label={t.errors}>{run.errors}</Metric>
      <Metric label={t.warmupFailures}>{warmupFailures}</Metric>
    </div>
    <div className="run-toolbar"><h3>{t.levels}</h3>
      {otherRuns.length > 0 && <label>{t.baseline}<select value={baselineID} onChange={event => setBaseline(event.target.value)}>
        <option value="">{t.select}</option>{otherRuns.map(value => <option key={value.id} value={value.id}>
          {value.name} · {value.connection.model} · {new Date(value.started_at).toLocaleString()}</option>)}
      </select></label>}
    </div>
    {stages.length > 0 && <>
      <div className="chart-grid">
        <section className="panel chart-panel"><h3>{t.p95}</h3><Suspense fallback={<p className="subtle">{t.loading}</p>}>
          <Chart levels={levels} axis="ms" description={t.p95} curves={baseline ? [...latency, { name: t.baseline, baseline: true, values: values(baseline, "p95_ms") }] : latency} />
        </Suspense></section>
        <section className="panel chart-panel"><h3>{t.rps}</h3><Suspense fallback={<p className="subtle">{t.loading}</p>}>
          <Chart levels={levels} axis="req/s" description={t.rps} curves={baseline ? [...throughput, { name: t.baseline, baseline: true, values: values(baseline, "requests_per_second") }] : throughput} />
        </Suspense></section>
      </div>
      <section className="panel table-wrap">
        <table><thead><tr><th>{t.parallel}</th><th>{t.successRate}</th><th>{t.p95}</th><th>{t.firstTextP95}</th><th>{t.rps}</th><th>{t.tokensPerSecond}</th></tr></thead>
          <tbody>{stages.map(value => <StageRow key={value.level} stage={value} base={baseline?.stages?.find(item => item.level === value.level)} chosen={value.level === shownLevel}
            choose={() => { setLevel(value.level); if (shownLevel !== value.level) setRows([]); setOffset(0); setIndex(undefined); setDetail(null); }} t={t} />)}</tbody>
        </table>
      </section>
      <div className="run-toolbar"><h3>{t.requestDetails}</h3><span className="subtle">{t.parallel} · {shownLevel}</span></div>
      <ErrorNotice error={error} t={t} />
      <div className={`result-layout${detail ? " result-layout--detail" : ""}`}>
        <div className="panel table-wrap">
          <table><thead><tr><th>{t.finish}</th><th>{t.result}</th><th>{t.elapsed}</th><th>{t.firstText}</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.index} data-selected={row.index === index}>
              <td><button className="cell-button mono" onClick={() => { if (index !== row.index) { setIndex(row.index); setDetail(null); } }}>#{row.index + 1}</button></td>
              <td><Status value={row.outcome} t={t} /></td><td className="mono">{millis(row.latency_ms, t)}</td><td className="mono">{millis(row.first_text_ms, t)}</td>
            </tr>)}</tbody>
          </table>
          <Pager t={t} size={size} offset={offset} available={stage?.finished ?? 0}
            change={value => { setDetail(null); setIndex(undefined); setOffset(value); }} />
        </div>
        {detail && <Detail key={detail.index} title={t.requestDetails} close={() => { setDetail(null); setIndex(undefined); }}
          candidate={detail} t={t} />}
      </div>
    </>}
  </section>;
}

function StageRow({ stage, base, chosen, choose, t }: { stage: Stage; base?: Stage; chosen: boolean; choose: () => void; t: Labels }) {
  function throughput(value: number | null | undefined) { return typeof value === "number" ? value.toFixed(2) : t.none; }
  function rate(value: Stage) { return value.finished ? `${(100 * value.successful / value.finished).toFixed(1)}%` : t.none; }
  return <tr data-selected={chosen}>
    <td><button className="cell-button mono" aria-pressed={chosen} onClick={choose}>{stage.level}</button></td>
    <td className="mono">{rate(stage)}<small>{stage.successful}/{stage.finished}</small>{base && <small>{t.baseline} {rate(base)}</small>}</td>
    <td className="mono">{millis(stage.p95_ms, t)}{base && <small>{t.baseline} {millis(base.p95_ms, t)}</small>}</td>
    <td className="mono">{millis(stage.first_text_p95_ms, t)}<small>n={stage.first_text_samples}</small>{base && <small>{t.baseline} {millis(base.first_text_p95_ms, t)}</small>}</td>
    <td className="mono">{throughput(stage.requests_per_second)}{base && <small>{t.baseline} {throughput(base.requests_per_second)}</small>}</td>
    <td className="mono">{throughput(stage.output_tokens_per_second)}<small>{stage.usage_samples}/{stage.successful}</small>{base && <small>{t.baseline} {throughput(base.output_tokens_per_second)}</small>}</td>
  </tr>;
}
