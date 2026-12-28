import { useState } from "react";
import { Plus, FlaskConical, Gauge, ArrowRight } from "lucide-react";
import { type BenchmarkSpec, type Run, type Connection, type Dataset, type RunSpec } from "./bridge";
import { Empty, Status } from "./components";
import { BenchmarkForm } from "./BenchmarkForm";
import { BenchmarkView } from "./BenchmarkView";
import { EvaluationForm } from "./EvaluationForm";
import { isDesktop } from "./preferences";
import { RunView } from "./RunView";
import type { Labels } from "./i18n";

export function Experiments({ runs, connections, datasets, refresh, t, canLoad, loadMore, showConnections, showDatasets }: {
  runs: Run[]; connections: Connection[]; datasets: Dataset[]; refresh: () => void; t: Labels;
  canLoad: boolean; loadMore: () => void; showConnections: () => void; showDatasets: () => void;
}) {
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<"quality" | "performance">("quality");
  const [draft, resetDraft] = useState(0);
  const [evaluation, setEvaluation] = useState<RunSpec>();
  const [benchmark, setBenchmark] = useState<BenchmarkSpec>();
  const run = runs.find(value => value.id === selected) ?? runs[0];
  const blocked = runs.some(value => value.state === "running");
  const empty = !run && !editing;

  function started(value: Run) { setSelected(value.id); setEditing(false); refresh(); }
  const props = { connections, datasets, close: () => setEditing(false), started, blocked, t };
  return <>
    <div className="page-heading"><h1>{t.experiments}</h1>
      <button className="button button--primary" disabled={!isDesktop || editing} onClick={() => {
        setEvaluation(undefined); setBenchmark(undefined); setEditing(true);
      }}><Plus size={16} />{t.newRun}</button>
    </div>
    {editing && <>
      <div className="segmented" aria-label={t.workload}>
        <button aria-pressed={kind === "quality"} onClick={() => setKind("quality")}><FlaskConical size={15} />{t.quality}</button>
        <button aria-pressed={kind === "performance"} onClick={() => setKind("performance")}><Gauge size={15} />{t.performance}</button>
      </div>
      <div hidden={kind !== "quality"}><EvaluationForm key={draft} initial={evaluation} {...props} /></div>
      <div hidden={kind !== "performance"}><BenchmarkForm key={draft} initial={benchmark} {...props} /></div>
    </>}
    {empty && <Empty title={t.emptyRuns}>
      <p>{t.startHere}</p>
      {isDesktop && (connections.length === 0 || datasets.length === 0) && <div className="actions">
        {connections.length === 0 && <button className="button" onClick={showConnections}>{t.connections}<ArrowRight size={14} /></button>}
        {datasets.length === 0 && <button className="button" onClick={showDatasets}>{t.datasets}<ArrowRight size={14} /></button>}
      </div>}
    </Empty>}
    {run && <div className="experiment-layout">
      <aside className="panel history">
        <h2>{t.oldRuns}</h2>
        <ul>
          {runs.map(value => <li key={value.id}>
            <button aria-current={value.id === run.id} onClick={() => setSelected(value.id)}>
              {value.kind === "benchmark" ? <Gauge size={15} /> : <FlaskConical size={15} />}
              <span><strong>{value.name}</strong><small>{value.connection.model}</small></span>
              <Status value={value.state} t={t} />
            </button>
          </li>)}
        </ul>
        {canLoad && <button className="button history__more" onClick={loadMore}>{t.showMore}</button>}
      </aside>
      {run.kind === "benchmark" ? <BenchmarkView key={run.id} run={run} history={runs} duplicate={spec => {
        setBenchmark(spec); setKind("performance"); resetDraft(value => value + 1); setEditing(true);
      }} refresh={refresh} t={t} /> : <RunView key={run.id} run={run} history={runs} duplicate={spec => {
        setEvaluation(spec); setKind("quality"); resetDraft(value => value + 1); setEditing(true);
      }} refresh={refresh} t={t} />}
    </div>}
  </>;
}
