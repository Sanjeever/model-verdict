import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Boxes, Database, Layers, Minus, Monitor, Moon, Settings2, Square, Sun, X } from "lucide-react";
import { Window } from "@wailsio/runtime";
import { Desktop, Workbench, type Connection, type Dataset, type Run } from "./bridge";
import { ErrorNotice } from "./components";
import { Experiments } from "./Experiments";
import { Connections, Datasets } from "./Library";
import { labels, type Labels } from "./i18n";
import { isDesktop, usePreferences, type Preference } from "./preferences";

type View = "experiments" | "datasets" | "connections" | "settings";

const navigation = [
  { id: "experiments", Icon: Layers },
  { id: "connections", Icon: Boxes },
  { id: "datasets", Icon: Database },
  { id: "settings", Icon: Settings2 },
] satisfies Array<{ id: View; Icon: typeof Database }>;

function Appearance({ t, theme, setTheme }: {
  t: Labels; theme: Preference; setTheme: (value: Preference) => void;
}) {
  return <div className="appearance" role="group" aria-label={t.appearance}>
    {([["system", Monitor], ["light", Sun], ["dark", Moon]] as const).map(([id, Icon]) =>
      <button key={id} aria-pressed={theme === id} title={t[id]} aria-label={t[id]}
        onClick={() => setTheme(id)}><Icon size={15} /></button>)}
  </div>;
}

function TitleBar({ t, preferences }: { t: Labels; preferences: ReturnType<typeof usePreferences> }) {
  const mac = navigator.userAgent.includes("Macintosh");
  return <header className={`titlebar${mac && isDesktop ? " titlebar--mac" : ""}`}>
    <div className="brand"><img src="./icon.png" width="28" height="28" alt="" />Model Verdict</div>
    <span className="titlebar__workspace">{isDesktop ? t.local : t.previewLabel}</span>
    <Appearance t={t} {...preferences} />
    {isDesktop && !mac && <div className="window-controls">
      <button title={t.minimize} aria-label={t.minimize} onClick={() => void Window.Minimise()}><Minus size={15} /></button>
      <button title={t.maximize} aria-label={t.maximize} onClick={() => void Window.ToggleMaximise()}><Square size={11} /></button>
      <button title={t.close} aria-label={t.close} onClick={() => void Window.Close()}><X size={16} /></button>
    </div>}
  </header>;
}

export function App() {
  const [view, setView] = useState<View>("experiments");
  const scroll = useRef<HTMLDivElement>(null);
  const positions = useRef<Partial<Record<View, number>>>({});
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = positions.current[view] ?? 0;
  }, [view]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [version, update] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [loaded, setLoaded] = useState(!isDesktop);
  const [historySize, setHistorySize] = useState(40);
  const preferences = usePreferences();
  const t = labels(preferences.locale);
  const refresh = () => update(value => value + 1);

  useEffect(() => {
    if (isDesktop) void Desktop.SetLocale(preferences.locale).catch(setError);
  }, [preferences.locale]);

  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    void Promise.all([Workbench.Connections(), Workbench.Datasets()]).then(([connections, datasets]) => {
      if (!active) return;
      setConnections(connections ?? []);
      setDatasets(datasets ?? []);
      setError(null);
    }).catch(error => { if (active) setError(error); });
    return () => { active = false; };
  }, [version]);

  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    let timer: number | undefined;
    async function refreshRuns() {
      try {
        const size = 40;
        const pages = await Promise.all(Array.from({ length: historySize / size }, (_, i) => Workbench.Runs(i * size, size)));
        if (!active) return;
        const values = pages.flatMap(page => page ?? []);
        setRuns(values);
        if (values.some(value => value.state === "running")) timer = window.setTimeout(() => void refreshRuns(), 800);
      } catch (error) {
        if (active) setError(error);
      } finally {
        if (active) setLoaded(true);
      }
    }
    void refreshRuns();
    return () => { active = false; window.clearTimeout(timer); };
  }, [historySize, version]);

  return <div className="app">
    <TitleBar t={t} preferences={preferences} />
    <nav className="navigation" aria-label={t.workspace}>
      {navigation.map(({ id, Icon }) => <button key={id} title={t[id]} aria-label={t[id]}
        aria-current={id === view ? "page" : undefined} onClick={() => setView(id)}>
        <Icon size={16} /><span>{t[id]}</span>
      </button>)}
    </nav>
    <div className="layout" ref={scroll} onScroll={event => { positions.current[view] = event.currentTarget.scrollTop; }}>
      <main className="workspace">
        <ErrorNotice error={error} t={t} />
        {!loaded && <p className="note" role="status">{t.loading}</p>}
        {view === "settings" && <>
          <div className="page-heading"><h1>{t.settings}</h1></div>
          <div className="settings panel">
            <div><span>{t.appearance}</span><div className="segmented" role="group" aria-label={t.appearance}>
              {(["system", "light", "dark"] as const).map(theme => <button key={theme}
                aria-pressed={preferences.theme === theme} onClick={() => preferences.setTheme(theme)}>{t[theme]}</button>)}
            </div></div>
            <label>{t.language}<select value={preferences.language} onChange={event => {
              const value = event.target.value;
              if (value === "system" || value === "en" || value === "zh-CN") preferences.setLanguage(value);
            }}>
              <option value="system">{t.system}</option><option value="en">English</option><option value="zh-CN">简体中文</option>
            </select></label>
          </div>
        </>}
        <div hidden={view !== "connections"}><Connections values={connections} changed={refresh} t={t} /></div>
        <div hidden={view !== "datasets"}><Datasets values={datasets} changed={refresh} t={t} /></div>
        <div hidden={view !== "experiments"}><Experiments runs={runs} connections={connections} datasets={datasets} refresh={refresh}
          t={t} canLoad={runs.length === historySize} loadMore={() => setHistorySize(value => value + 40)}
          showDatasets={() => setView("datasets")} showConnections={() => setView("connections")} /></div>
        {!isDesktop && <p className="preview"><Monitor size={14} />{t.preview}</p>}
      </main>
    </div>
  </div>;
}
