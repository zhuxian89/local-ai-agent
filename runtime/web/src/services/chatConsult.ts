import type { AgentStatus } from "./agents";
import { agentDisplayName } from "./agentSetup";
import type { CandidateItem } from "./candidates";

export type Consultation = {
  agent: string;
  model: string;
  review_seq?: number;
  incomplete?: boolean;
};

export type ModelChoice = {
  agent: string;
  model: string;
  name: string;
  mention: string;
  preferred: boolean;
};

export function consultationModels(agents: AgentStatus[] = []): ModelChoice[] {
  const choices = agents.filter(a => a.installed && a.available).flatMap(a =>
    (a.models || []).filter(m => !m.hidden && m.id).map(m => ({
      agent: a.name, model: m.id, name: m.name?.trim() || m.id,
      preferred: m.id === (a.default_model_id || a.current_model_id),
    })),
  );
  const names = new Map<string, number>();
  for (const c of choices) {
    const key = c.name.toLowerCase();
    names.set(key, (names.get(key) || 0) + 1);
  }
  return choices.map(c => ({
    ...c,
    mention: names.get(c.name.toLowerCase()) === 1 ? c.name : c.agent + "/" + c.model,
  }));
}

export function modelCandidates(choices: ModelChoice[], query: string, en: boolean): CandidateItem[] {
  const q = query.toLowerCase();
  const matches = choices.filter(c =>
    [c.mention, c.name, c.model, c.agent].some(value => value.toLowerCase().includes(q)),
  );
  if (!q) {
    const first = new Map<string, ModelChoice>();
    for (const c of choices) {
      if (!first.has(c.agent) || c.preferred) first.set(c.agent, c);
    }
    matches.sort((a, b) => Number(first.get(b.agent) === b) - Number(first.get(a.agent) === a));
  }
  return matches.slice(0, q ? 30 : 6).map(c => ({
    name: c.mention, type: "model",
    description: agentDisplayName(c.agent) + (en ? " · Read only" : " · 只读"),
  }));
}

const boundary = /[\s,，。!?！？:：;；、）)\]]/u;

function exactLength(tail: string, value: string) {
  return tail.startsWith(value.toLowerCase()) && (!tail[value.length] || boundary.test(tail[value.length]))
    ? value.length : 0;
}

function findModels(tail: string, choices: ModelChoice[]) {
  // Prefer the full model name over a shorter prefix like "Claude".
  let longest = 0;
  let matches: ModelChoice[] = [];
  for (const c of choices) {
    const length = Math.max(exactLength(tail, c.mention), exactLength(tail, c.model), exactLength(tail, c.agent + "/" + c.model));
    if (!length || length < longest) continue;
    if (length > longest) matches = [];
    matches.push(c);
    longest = length;
  }
  if (matches.length) return matches;

  const alias = tail.split(boundary, 1)[0];
  if (!alias) return [];
  const own = choices.filter(c => c.agent.toLowerCase() === alias);
  const family = own.length ? own : choices.filter(c =>
    [c.model, c.name].some(s => s.toLowerCase().split(/[\s-]/, 1)[0] === alias),
  );
  const preferred = family.filter(c => c.preferred);
  return preferred.length === 1 ? preferred : family;
}

// Only check the submitted text, excluding shared code, file references and quotes.
export function consultationFromText(text: string, choices: ModelChoice[], en: boolean):
  { choice?: ModelChoice; error?: string; unavailable?: boolean } {
  if (!text.includes("@")) return {};
  const plain = text.replace(/```[^]*?(?:```|$)|~~~[^]*?(?:~~~|$)/g, " ").replace(/^\s*>.*$|`[^`\n]*`|\[(?:read file|file|use skill):[^\]]*\]/gmi, " ");
  let choice: ModelChoice | undefined;
  for (const m of plain.matchAll(/(?:^|[\s(（\[，。！？,!?;；、：:）)\]])@(?=\S)/gu)) {
    const tail = plain.slice(m.index! + m[0].length).toLowerCase();
    const targets = findModels(tail, choices);
    if (!targets.length) {
      // A leading model request must not silently run with the writer's permissions
      // while discovery is pending. A server with that name is resolved on send.
      if (!plain.slice(0, m.index).trim() && /^(claude|gemini|gpt|codex)(?:[\s，。！？,!?：:]|$)/u.test(tail)) {
        return { unavailable: true };
      }
      continue;
    }
    if (targets.length > 1) return { error: en ? "Pick a specific model from @ suggestions." : "有多个匹配模型，请从 @ 列表选择具体型号。" };
    if (choice && choice !== targets[0]) return { error: en ? "Invite one model per message." : "每条消息请点名一个模型。" };
    choice = targets[0];
  }
  return { choice };
}
