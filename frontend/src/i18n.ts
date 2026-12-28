import type { Locale } from "./preferences";

export const en = {
  workspace: "Workspace",
  experiments: "Experiments",
  datasets: "Datasets",
  connections: "Connections",
  settings: "Settings",
  appearance: "Appearance",
  language: "Language",
  system: "Follow system",
  light: "Light",
  dark: "Dark",
  minimize: "Minimize",
  maximize: "Maximize or restore",
  close: "Close window",
  local: "Local workspace",
  emptyRuns: "No experiments yet",
  emptyDatasets: "No datasets yet",
  emptyConnections: "No model connections yet",
  startHere: "Start with a model connection.",
};

const zh: typeof en = {
  workspace: "工作区",
  experiments: "实验",
  datasets: "数据集",
  connections: "模型连接",
  settings: "设置",
  appearance: "外观",
  language: "语言",
  system: "跟随系统",
  light: "浅色",
  dark: "深色",
  minimize: "最小化",
  maximize: "最大化或还原",
  close: "关闭窗口",
  local: "本地工作区",
  emptyRuns: "暂无实验",
  emptyDatasets: "暂无数据集",
  emptyConnections: "暂无模型连接",
  startHere: "先添加一个模型连接。",
};

export type Labels = typeof en;
export function labels(locale: Locale) {
  return locale === "zh-CN" ? zh : en;
}
