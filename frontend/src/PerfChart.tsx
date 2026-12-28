import { useEffect, useRef } from "react";
import { init, use, type EChartsCoreOption } from "echarts/core";
import { LineChart } from "echarts/charts";
import { AriaComponent, GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

use([LineChart, AriaComponent, GridComponent, TooltipComponent, CanvasRenderer]);

export type Curve = {
  name: string;
  values: Array<number | null | undefined>;
  baseline?: boolean;
};

export default function PerfChart({ levels, curves, axis, description }: {
  levels: number[]; curves: Curve[]; axis: string; description: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current) return;
    const element = root.current;
    const chart = init(element);
    const render = () => {
      const css = getComputedStyle(document.documentElement);
      const color = (token: string) => css.getPropertyValue(token).trim();
      const options: EChartsCoreOption = {
        animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        animationDuration: 150, animationDurationUpdate: 120,
        color: [color("--accent"), color("--muted")],
        textStyle: { color: color("--muted"), fontFamily: "Geist Variable, system-ui" },
        aria: { enabled: true, label: { description } },
        grid: { left: 10, right: 16, top: 10, bottom: 10, containLabel: true },
        tooltip: { trigger: "axis", renderMode: "richText", backgroundColor: color("--surface"),
          borderColor: color("--line"), textStyle: { color: color("--text") } },
        xAxis: { type: "category", boundaryGap: false, data: levels.map(String), axisLine: { lineStyle: { color: color("--line") } } },
        yAxis: { type: "value", splitNumber: 3, min: 0, axisLabel: { formatter: `{value} ${axis}` },
          splitLine: { lineStyle: { color: color("--line") } } },
        series: curves.map(curve => ({
          name: curve.name, type: "line", data: curve.values.map(value => value ?? null),
          symbolSize: 7, lineStyle: { width: 2, type: curve.baseline ? "dashed" : "solid" },
          itemStyle: { color: color(curve.baseline ? "--muted" : "--accent") },
        })),
      };
      chart.setOption(options);
    };
    render();
    const resize = new ResizeObserver(() => chart.resize());
    resize.observe(element);
    const theme = new MutationObserver(render);
    theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => { theme.disconnect(); resize.disconnect(); chart.dispose(); };
  }, [levels, curves, axis, description]);
  return <div className="perf-chart" ref={root} role="img" aria-label={description} />;
}
