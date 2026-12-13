import { appPath } from "./base";
import { protectedAPIReady, protectedJSON } from "./api";

// Agent status service

export type AgentStatus = {
  name: string;
  protocol?: string;
  brief?: string;
  installed: boolean;
  available: boolean;
  probe_pending?: boolean;
  version?: string;
  error?: string;
  last_probe?: string;
  current_model_id?: string;
  current_mode_id?: string;
  default_model_id?: string;
  default_effort?: string;
  default_fast_service?: string;
  last_config_selection?: AgentLastConfigSelection;
  supports_api_provider_switch?: boolean;
  supported_api_provider_protocols?: string[];
  supports_fast_service?: boolean;
  efforts?: string[];
  models?: AgentModelInfo[];
  modes?: AgentModeInfo[];
  models_error?: string;
  modes_error?: string;
  commands?: AgentCommandInfo[];
  commands_error?: string;
  install_commands?: string[];
  update_commands?: string[];
  update_check_supported?: boolean;
};

export type AgentUpdateCheck = {
  agent: string;
  current_version: string;
  latest_version: string;
  has_update: boolean;
};

export type AgentLastConfigSelection = {
  type?: string;
  id?: string;
  name?: string;
};

export type AgentModelInfo = {
  defaultContext?: number;
  maxContext?: number;
  effectiveContextPercent?: number;
  id: string;
  name: string;
  description?: string;
  hidden?: boolean;
  supportEffort?: boolean;
  efforts?: string[];
};

export type AgentModeInfo = {
  id: string;
  name: string;
  description?: string;
};

export type AgentCommandInfo = {
  name: string;
  description?: string;
  argument_hint?: string;
};

export type ShellStatus = {
  id: string;
  name?: string;
  label: string;
  command: string;
  resolved_command?: string;
  args?: string[];
  default?: boolean;
};

const AGENT_EFFORTS = ["low", "medium", "high", "xhigh", "max", "ultra"];
// Agent-wide efforts combine multiple models. Only a model can opt into persistent.
const MODEL_EFFORTS = [...AGENT_EFFORTS, "persistent"];
function normalizeEfforts(input: unknown, allowed: string[]): string[] | undefined {
  if (!Array.isArray(input)) {
    return undefined;
  }
  const seen = new Set<string>();
  const efforts: string[] = [];
  for (const item of input) {
    const value = String(item || "").trim().toLowerCase();
    if (!allowed.includes(value)) {
      continue;
    }
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    efforts.push(value);
  }
  return efforts;
}

function normalizeAgentStatus(input: unknown): AgentStatus | null {
  if (!input || typeof input !== "object") {
    return null;
  }
  const agent = input as AgentStatus;
  const models = Array.isArray(agent.models)
    ? agent.models.map((model) => ({
        ...model,
        efforts: normalizeEfforts(model.efforts, MODEL_EFFORTS),
      }))
    : agent.models;
  return {
    ...agent,
    efforts: normalizeEfforts(agent.efforts, AGENT_EFFORTS),
    models,
    default_fast_service:
      typeof agent.default_fast_service === "string"
        ? agent.default_fast_service
        : "",
    supports_fast_service: !!agent.supports_fast_service,
  };
}

let cachedAgents: AgentStatus[] = [];
let cachedAgentCatalog: AgentStatus[] = [];
let cachedShells: ShellStatus[] = [];
let lastFetch = 0;
let lastCatalogFetch = 0;
let inFlightAgents: Promise<{ agents: AgentStatus[]; shells: ShellStatus[] }> | null = null;
let inFlightCatalog: Promise<{ agents: AgentStatus[]; shells: ShellStatus[] }> | null = null;
let refreshAgentsAfterFlight = false;
let refreshCatalogAfterFlight = false;
const CACHE_TTL = 30000; // 30 seconds

function normalizeShellStatus(input: unknown): ShellStatus | null {
  if (!input || typeof input !== "object") {
    return null;
  }
  const shell = input as ShellStatus;
  const id = String(shell.id || shell.command || "").trim();
  const command = String(shell.command || id).trim();
  if (!id || !command) {
    return null;
  }
  return {
    id,
    command,
    name: typeof shell.name === "string" ? shell.name : undefined,
    resolved_command: typeof shell.resolved_command === "string" ? shell.resolved_command : undefined,
    label: String(shell.name || shell.label || id).trim() || id,
    args: Array.isArray(shell.args) ? shell.args.map((item) => String(item)) : undefined,
    default: !!shell.default,
  };
}

async function fetchAgentRuntime(force = false, includeAll = false, throwOnError = false): Promise<{ agents: AgentStatus[]; shells: ShellStatus[] }> {
  const now = Date.now();
  const agentCache = includeAll ? cachedAgentCatalog : cachedAgents;
  const agentLastFetch = includeAll ? lastCatalogFetch : lastFetch;
  const inFlight = includeAll ? inFlightCatalog : inFlightAgents;
  if (!force && agentCache.length > 0 && now - agentLastFetch < CACHE_TTL) {
    if (includeAll) {
      return { agents: cachedAgentCatalog, shells: cachedShells };
    }
    return { agents: cachedAgents, shells: cachedShells };
  }
  if (!protectedAPIReady()) {
    return { agents: agentCache, shells: cachedShells };
  }

  if (inFlight && force) {
    // A status event may arrive after the server took the in-flight snapshot.
    // Join the request, but require a newer snapshot before resolving callers.
    if (includeAll) refreshCatalogAfterFlight = true;
    else refreshAgentsAfterFlight = true;
  }
  const request = inFlight ?? (async () => {
    let data: any;
    do {
      if (includeAll) refreshCatalogAfterFlight = false;
      else refreshAgentsAfterFlight = false;
      data = await protectedJSON<any>(appPath(includeAll ? "/api/agents?all=1" : "/api/agents"));
    } while (includeAll ? refreshCatalogAfterFlight : refreshAgentsAfterFlight);
    const agentItems: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.agents) ? data.agents : [];
    const shellItems: unknown[] = Array.isArray(data?.shells) ? data.shells : [];
    const nextAgents = agentItems
      ? agentItems.map(normalizeAgentStatus).filter((item): item is AgentStatus => item !== null)
      : [];
    if (includeAll) {
      cachedAgentCatalog = nextAgents;
      lastCatalogFetch = Date.now();
    } else {
      cachedAgents = nextAgents;
      lastFetch = Date.now();
    }
    cachedShells = shellItems.map(normalizeShellStatus).filter((item): item is ShellStatus => item !== null);
    return { agents: nextAgents, shells: cachedShells };
  })();
  if (includeAll) {
    inFlightCatalog = request;
  } else {
    inFlightAgents = request;
  }
  try {
    return await request;
  } catch (err) {
    console.error("Failed to fetch agents:", err);
    if (throwOnError) throw err;
    return { agents: agentCache, shells: cachedShells };
  } finally {
    if (includeAll && inFlightCatalog === request) {
      inFlightCatalog = null;
    } else if (!includeAll && inFlightAgents === request) {
      inFlightAgents = null;
    }
  }
}

export async function fetchAgents(force = false, options: { throwOnError?: boolean } = {}): Promise<AgentStatus[]> {
  const data = await fetchAgentRuntime(force, false, options.throwOnError);
  return data.agents;
}

export async function fetchAgentCatalog(force = false, options: { throwOnError?: boolean } = {}): Promise<AgentStatus[]> {
  const data = await fetchAgentRuntime(force, true, options.throwOnError);
  return data.agents;
}

export async function restartAgent(agent: string): Promise<{ restarting: boolean; agent: string }> {
  return protectedJSON<{ restarting: boolean; agent: string }>(appPath("/api/agents/restart"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent }),
  });
}

export async function probeAgent(agent: string, signal?: AbortSignal): Promise<{ probing: boolean; agent: string }> {
  return protectedJSON<{ probing: boolean; agent: string }>(appPath("/api/agents/probe"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent }),
    signal,
  });
}

export async function checkAgentUpdate(agent: string): Promise<AgentUpdateCheck> {
  return protectedJSON<AgentUpdateCheck>(appPath("/api/agents/check-update"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent }),
  });
}

export async function fetchShells(force = false): Promise<ShellStatus[]> {
  const data = await fetchAgentRuntime(force);
  return data.shells;
}
