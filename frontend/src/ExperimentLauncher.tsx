import { ArrowUpRight, ChartNoAxesCombined, ListChecks } from "lucide-react";
import type { Labels } from "./i18n";
import "./launcher.css";

export type Workload = "quality" | "performance";

function Distribution() {
  return <svg viewBox="0 0 480 144" fill="currentColor" aria-hidden="true">
    {Array.from({ length: 59 }, (_, column) => {
      const x = column * 8 + 8;
      const height = 1 + Math.round(12 * Math.exp(-(((x - 199) / 64) ** 2)) +
        7 * Math.exp(-(((x - 312) / 51) ** 2)));
      return <g key={x} opacity={Math.min(1, column / 9, (58 - column) / 9)}>
        {Array.from({ length: height }, (_, row) =>
          <rect key={row} x={x - 2.5} y={118 - row * 8} width="5" height="5" rx="1"
            opacity={0.15 + 0.85 * ((row + 1) / height) ** 2} />)}
      </g>;
    })}
    <path stroke="currentColor" strokeDasharray="3 4" d="M256 15V134" />
    <path d="M251 12h10l-5 6z" />
  </svg>;
}

function LoadCurve() {
  return <svg viewBox="0 0 480 144" fill="none" stroke="currentColor" aria-hidden="true">
    {Array.from({ length: 13 }, (_, i) => <path key={i} opacity={1 - i * .073} strokeWidth={i ? 1.25 : 2}
      d={`M0 112 C72 112 90 ${103 - i * 3} 134 ${79 + i * 3} S201 ${121 + i} 248 ${68 + i * 4} S307 ${14 + i * 7} 340 ${42 + i * 5} S398 ${93 + i * 3} 480 ${12 + i * 8}`} />)}
    <path strokeDasharray="3 4" d="M248 14V132" />
    <circle cx="248" cy="68" r="10" fill="currentColor" opacity=".14" />
    <circle cx="248" cy="68" r="4" fill="currentColor" stroke="var(--surface)" strokeWidth="2" />
  </svg>;
}

export function ExperimentLauncher({ open, t }: { open: (kind: Workload) => void; t: Labels }) {
  return <div className="launcher">
    {([["quality", ListChecks, Distribution, t.qualityHint],
      ["performance", ChartNoAxesCombined, LoadCurve, t.performanceHint]] as const).map(([id, Icon, Graphic, hint]) =>
      <button key={id} className={`panel launcher__option launcher__option--${id}`} onClick={() => open(id)}>
        <span className="launcher__art"><Graphic /></span>
        <span className="launcher__title"><Icon size={20} />{t[id]}<ArrowUpRight size={19} /></span>
        <span className="launcher__hint">{hint}</span>
      </button>)}
  </div>;
}
