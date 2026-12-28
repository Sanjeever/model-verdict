import { useLayoutEffect, useRef, useState } from "react";
import { Plus, ListChecks, ChartNoAxesCombined, History } from "lucide-react";
import { type BenchmarkSpec, type Run, type Connection, type Dataset, type RunSpec } from "./bridge";
import { Status } from "./components";
import { ExperimentLauncher, type Workload } from "./ExperimentLauncher";
import { BenchmarkForm } from "./BenchmarkForm";
import { BenchmarkView } from "./BenchmarkView";
import { EvaluationForm } from "./EvaluationForm";
import { RunView } from "./RunView";
import type { Labels } from "./i18n";

export function Experiments({ runs, connections, datasets, refresh, t, canLoad, loadMore, showConnections, showDatasets }: {
  runs: Run[]; connections: Connection[]; datasets: Dataset[]; refresh: () => void; t: Labels;
  canLoad: boolean; loadMore: () => void; showConnections: () => void; showDatasets: () => void;
}) {
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<Workload>("quality");
  const [evaluation, setEvaluation] = useState<RunSpec>();
  const [benchmark, setBenchmark] = useState<BenchmarkSpec>();
  const run = runs.find(value => value.id === selected) ?? runs[0];
  const blocked = runs.some(value => value.state === "running");
  const heading = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [run?.id, editing]);

  function started(value: Run) { setSelected(value.id); setEditing(false); refresh(); }
  function open(type: Workload, quality?: RunSpec, performance?: BenchmarkSpec) {
    setKind(type);
    setEvaluation(quality);
    setBenchmark(performance);
    setEditing(true);
  }
  const props = { connections, datasets, close: () => setEditing(false), started, blocked, t, showConnections, showDatasets };
  return <>
    <div className="page-heading" ref={heading}><h1>{editing ? t.newRun : t.experiments}</h1>
      {!editing && run && <button className="button button--primary" onClick={() => open(kind)}><Plus size={16} />{t.newRun}</button>}
      {!editing && !run && !connections.length && <button className="button button--primary" onClick={showConnections}>
        <Plus size={16} />{t.addConnection}</button>}
    </div>
    {editing && <div className="composer">
      <div className="segmented" role="group" aria-label={t.workload}>
        <button aria-pressed={kind === "quality"} onClick={() => setKind("quality")}><ListChecks size={16} />{t.quality}</button>
        <button aria-pressed={kind === "performance"} onClick={() => setKind("performance")}><ChartNoAxesCombined size={16} />{t.performance}</button>
      </div>
      {blocked && <p className="note">{t.errorsByCode.workspace_busy}</p>}
      <div hidden={kind !== "quality"}><EvaluationForm initial={evaluation} {...props} /></div>
      <div hidden={kind !== "performance"}><BenchmarkForm initial={benchmark} {...props} /></div>
    </div>}
    {!run && !editing && <>
      <ExperimentLauncher open={open} t={t} />
      <h2>{t.oldRuns}</h2>
      <div className="empty empty-history"><History size={23} /><p>{t.emptyRuns}</p></div>
    </>}
    {run && <div hidden={editing}><div className="experiment-layout">
      <aside className="panel history">
        <h2>{t.oldRuns}</h2>
        <ul>
          {runs.map(value => <li key={value.id}>
            <button aria-current={value.id === run.id} onClick={() => setSelected(value.id)}
              title={`${value.name} · ${value.connection.model} · ${new Date(value.started_at).toLocaleString()}`}>
              {value.kind === "benchmark" ? <ChartNoAxesCombined size={15} /> : <ListChecks size={15} />}
              <span><strong>{value.name}</strong><small>{value.connection.model}</small></span>
              <Status value={value.state} t={t} />
              <time dateTime={value.started_at}>{new Date(value.started_at).toLocaleString(undefined,
                { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</time>
            </button>
          </li>)}
        </ul>
        {canLoad && <button className="button history__more" onClick={loadMore}>{t.showMore}</button>}
      </aside>
      {run.kind === "benchmark" ? <BenchmarkView key={run.id} run={run} history={runs} duplicate={spec => {
        open("performance", undefined, spec);
      }} refresh={refresh} t={t} /> : <RunView key={run.id} run={run} history={runs} duplicate={spec => {
        open("quality", spec);
      }} refresh={refresh} t={t} />}
    </div></div>}
  </>;
}
