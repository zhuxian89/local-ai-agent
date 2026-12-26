import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n";
import type { AgentStatus } from "../../services/agents";
import { getAgentDefaults } from "../../services/agentDefaults";
import { deviceProject, deviceSettings, listDevices, saveDeviceSettings, type Device, type DeviceSettings } from "../../services/deviceCollaboration";
import { AgentSelector } from "../AgentSelector";
import "./devices.css";

type Props = { root: string; sessionKey: string; agents: AgentStatus[]; prepare: () => ((text: string) => void) | undefined };
export function DevicePicker({ root, sessionKey, agents, prepare }: Props) {
  const en = useI18n().locale === "en-US";
  const title = en ? "Servers" : "服务器列表";
  const settingsTitle = en ? "Device collaboration" : "跨设备协作";
  const [menu, setMenu] = useState<"list" | "settings" | null>(null);
  const [items, setItems] = useState<Device[]>([]);
  const [projects, setProjects] = useState<{id:string; name:string}[]>([]);
  const [settings, setSettings] = useState<DeviceSettings>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const insert = useRef<ReturnType<Props["prepare"]>>(undefined);
  const anchor = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ right: 0, bottom: 0 });
  const change = (patch: Partial<DeviceSettings>) => setSettings(old => old && { ...old, ...patch });

  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await fn(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  function open() {
    insert.current = prepare();
    const rect = anchor.current!.getBoundingClientRect();
    setPosition({ right: Math.max(8, Math.min(innerWidth - 340, innerWidth - rect.right)), bottom: Math.max(8, innerHeight - rect.top + 8) });
    setMenu("list");
    setItems([]);
    void perform(async () => setItems(await listDevices(root, sessionKey)));
  }
  function configure() {
    setMenu("settings");
    setSettings(undefined);
    void perform(async () => {
      const { settings: saved, projects } = await deviceSettings();
      setProjects(projects);
      const first = agents.find(a => a.available);
      const defaults = getAgentDefaults(first);
      setSettings({
        ...saved,
        root: saved.root || (projects.length === 1 ? projects[0].id : ""),
        ...(!saved.agent && first ? { agent: first.name, mode: defaults.mode, model: defaults.model,
          effort: defaults.effort, fast_service: defaults.fastService } : {}),
      });
    });
  }
  return <>
    <button ref={anchor} type="button" aria-label={title} title={title} className="device-trigger"
      onMouseDown={e => e.preventDefault()} onClick={open}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/>
        <path d="M7 6.5h1M7 17.5h1"/>
      </svg>
    </button>
    {menu && createPortal(<div className="devices-overlay" onMouseDown={e => {
      if (e.target === e.currentTarget) setMenu(null);
    }} onKeyDown={e => { if (e.key === "Escape") setMenu(null); }}>
      <div role="dialog" className="devices-panel" style={position} aria-label={menu === "list" ? title : settingsTitle}>
        <div className="devices-row"><strong>{menu === "list" ? title : settingsTitle}</strong>
          <button type="button" aria-label={en ? "Close" : "关闭"} onClick={() => setMenu(null)}>×</button>
        </div>
        {busy && <small>{en ? "Loading…" : "加载中…"}</small>}
        {error && <div role="alert">{error}</div>}
        {menu === "list" ? <>
          {!busy && !error && !items.length && <small>{en ? "Enable collaboration on another device." : "请在另一台设备上开启跨设备协作"}</small>}
          {items.map(d => <button type="button" className="devices-row" key={d.id} disabled={!d.online || !!d.problem}
            onMouseDown={e => e.preventDefault()} onClick={() => { setMenu(null); insert.current?.("@" + d.name + " "); }}>
            <span>{d.name}</span><small>{deviceProject(d, en)}</small>
          </button>)}
          <button type="button" className="device-settings" disabled={busy} onClick={configure}>{en ? "Configure this device" : "本机协作设置"}</button>
        </> : settings && <>
          <label className="devices-row">{en ? "Accept requests" : "接收协作请求"}
            <input type="checkbox" checked={settings.enabled} onChange={e => change({ enabled: e.target.checked })}/>
          </label>
          {settings.enabled && <>
            {projects.length === 0 && <small>{en ? "Open a project first." : "请先打开项目"}</small>}
            <label className="devices-row">{en ? "Default project" : "默认协作项目"}
              <select value={settings.root} onChange={e => change({ root: e.target.value })}>
                <option value="">{en ? "Select project" : "选择项目"}</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <small>{en ? "New chats match by Git repository, then by project name. If neither matches, this project is used." : "新会话优先匹配同一 Git 仓库，其次匹配同名项目。都没找到时使用默认项目。"}</small>
            <div className="devices-row">{en ? "Model" : "协作模型"}
              <AgentSelector agents={agents} agent={settings.agent} model={settings.model} mode={settings.mode}
                effort={settings.effort} fastService={settings.fast_service} showLabel showChevron compact viewportMenu
                closeOnSelect={false} defaultExpandOptions allowDefaultModel
                onAgentChange={(agent, model) => {
                  const defaults = getAgentDefaults(agents.find(a => a.name === agent), model);
                  change({ agent, model: model || defaults.model, mode: defaults.mode, effort: defaults.effort, fast_service: defaults.fastService });
                }} onModeChange={mode => change({mode})} onEffortChange={effort => change({effort})}
                onFastServiceChange={fast_service => change({fast_service})} />
            </div>
          </>}
          <button type="button" className="device-settings"
            disabled={busy || (settings.enabled && (!settings.agent || !projects.some(p => p.id === settings.root)))}
            onClick={() => void perform(async () => { await saveDeviceSettings(settings); setMenu(null); })}>{en ? "Save" : "保存"}</button>
        </>}
      </div>
    </div>, document.body)}
  </>;
}
