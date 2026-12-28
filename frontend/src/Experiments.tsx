import { useState } from "react";
import { Plus, FlaskConical, ArrowRight } from "lucide-react";
import { type Run, type Connection, type Dataset, type RunSpec } from "./bridge";
import { Empty, Status } from "./components";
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
  const [initial, setInitial] = useState<RunSpec>();
  const run = runs.find(value => value.id === selected) ?? runs[0];
  const blocked = runs.some(value => value.state === "running");
  const empty = !run && !editing;

  return <>
    <div className="page-heading"><h1>{t.experiments}</h1>
      <button className="button button--primary" disabled={!isDesktop || editing} onClick={() => {
        setInitial(undefined); setEditing(true);
      }}><Plus size={16} />{t.newRun}</button>
    </div>
    {editing && <EvaluationForm connections={connections} datasets={datasets} initial={initial} close={() => setEditing(false)}
      started={value => { setSelected(value.id); setEditing(false); refresh(); }} blocked={blocked} t={t} />}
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
              <FlaskConical size={15} /><span><strong>{value.name}</strong><small>{value.connection.model}</small></span>
              <Status value={value.state} t={t} />
            </button>
          </li>)}
        </ul>
        {canLoad && <button className="button history__more" onClick={loadMore}>{t.showMore}</button>}
      </aside>
      <RunView key={run.id} run={run} history={runs} duplicate={spec => {
        setInitial(spec); setEditing(true);
      }} refresh={refresh} t={t} />
    </div>}
  </>;
}
