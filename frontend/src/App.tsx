import { useState } from "react";
import { ChartNoAxesCombined, Database, FlaskConical, Minus, Plug, Settings, Square, X } from "lucide-react";
import { Window } from "@wailsio/runtime";
import { labels, type Labels } from "./i18n";
import { isDesktop, usePreferences, type Language, type Preference } from "./preferences";

type View = "experiments" | "datasets" | "connections" | "settings";

const navigation = [
  { id: "experiments", Icon: FlaskConical },
  { id: "datasets", Icon: Database },
  { id: "connections", Icon: Plug },
  { id: "settings", Icon: Settings },
] satisfies Array<{ id: View; Icon: typeof Database }>;

function TitleBar({ t }: { t: Labels }) {
  const mac = navigator.userAgent.includes("Macintosh");
  return <header className={`titlebar${mac && isDesktop ? " titlebar--mac" : ""}`}>
    <div className="brand"><span className="brand-mark"><ChartNoAxesCombined size={17} /></span> Model Verdict</div>
    <span className="titlebar__workspace">{t.workspace}</span>
    {isDesktop && !mac && <div className="window-controls">
      <button title={t.minimize} aria-label={t.minimize} onClick={() => void Window.Minimise()}><Minus size={15} /></button>
      <button title={t.maximize} aria-label={t.maximize} onClick={() => void Window.ToggleMaximise()}><Square size={11} /></button>
      <button title={t.close} aria-label={t.close} onClick={() => void Window.Close()}><X size={16} /></button>
    </div>}
  </header>;
}

export function App() {
  const [view, setView] = useState<View>("experiments");
  const preferences = usePreferences();
  const t = labels(preferences.locale);
  const empty = { experiments: t.emptyRuns, datasets: t.emptyDatasets, connections: t.emptyConnections };
  return <div className="app">
    <TitleBar t={t} />
    <div className="layout">
      <aside className="sidebar">
        <nav aria-label={t.workspace}>
          {navigation.map(({ id, Icon }) => <button key={id} title={t[id]} aria-current={id === view ? "page" : undefined} onClick={() => setView(id)}>
            <Icon size={17} /><span>{t[id]}</span>
          </button>)}
        </nav>
        <div className="sidebar__footer"><span className="dot" />{t.local}</div>
      </aside>
      <main className="workspace">
        <div className="page-heading"><h1>{t[view]}</h1></div>
        {view === "settings" ? <div className="settings panel">
          <label>{t.appearance}<select value={preferences.theme} onChange={(event) => preferences.setTheme(event.target.value as Preference)}>
            <option value="system">{t.system}</option><option value="light">{t.light}</option><option value="dark">{t.dark}</option>
          </select></label>
          <label>{t.language}<select value={preferences.language} onChange={(event) => preferences.setLanguage(event.target.value as Language)}>
            <option value="system">{t.system}</option><option value="en">English</option><option value="zh-CN">简体中文</option>
          </select></label>
        </div> : <div className="empty"><h2>{empty[view]}</h2>{view === "experiments" && <p>{t.startHere}</p>}</div>}
      </main>
    </div>
  </div>;
}
