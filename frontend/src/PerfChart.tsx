import { useEffect, useRef } from "react";
import { graphic, init, use, type EChartsCoreOption } from "echarts/core";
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
  const instance = useRef<ReturnType<typeof init> | null>(null);
  useEffect(() => {
    if (!root.current) return;
    const element = root.current;
    const chart = init(element);
    instance.current = chart;
    const resize = new ResizeObserver(() => {
      if (element.clientWidth && element.clientHeight) chart.resize();
    });
    resize.observe(element);
    return () => { resize.disconnect(); chart.dispose(); instance.current = null; };
  }, []);
  useEffect(() => {
    const chart = instance.current;
    if (!chart) return;
    const render = () => {
      const css = getComputedStyle(document.documentElement);
      const color = (token: string) => css.getPropertyValue(token).trim();
      const options: EChartsCoreOption = {
        animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        animationDuration: 150, animationDurationUpdate: 120,
        color: [color("--blue"), color("--muted")],
        textStyle: { color: color("--muted"), fontFamily: "Geist Variable, system-ui" },
        aria: { enabled: true, label: { description } },
        grid: { left: 10, right: 16, top: 10, bottom: 10, containLabel: true },
        tooltip: { trigger: "axis", renderMode: "richText", backgroundColor: color("--surface"),
          borderColor: color("--line"), textStyle: { color: color("--text") } },
        xAxis: { type: "category", boundaryGap: false, data: levels.map(String), axisTick: { show: false },
          axisLabel: { color: color("--muted") }, axisLine: { lineStyle: { color: color("--line") } } },
        yAxis: { type: "value", splitNumber: 3, min: 0, axisLabel: { formatter: `{value} ${axis}` },
          splitLine: { lineStyle: { color: color("--line"), type: "dashed" } } },
        series: curves.map(curve => ({
          name: curve.name, type: "line", data: curve.values.map(value => value ?? null),
          symbol: "circle", symbolSize: 7, lineStyle: { width: 2, type: curve.baseline ? "dashed" : "solid" },
          itemStyle: { color: color(curve.baseline ? "--muted" : "--blue"), borderWidth: 1.5, borderColor: color("--surface") },
          areaStyle: curve.baseline ? undefined : {
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: color("--blue") + "30" }, { offset: 1, color: color("--blue") + "00" },
            ]),
          },
        })),
      };
      chart.setOption(options, { replaceMerge: ["series"] });
    };
    render();
    const theme = new MutationObserver(render);
    theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => theme.disconnect();
  }, [levels, curves, axis, description]);
  return <div className="perf-chart" ref={root} role="img" aria-label={description} />;
}
