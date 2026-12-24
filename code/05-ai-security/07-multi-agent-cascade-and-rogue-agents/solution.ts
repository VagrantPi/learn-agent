import { verify, type ApprovalForm, type Decision, type FormProblem, type Refusal, type Router, type RouterConfig, type Signed } from "./exercise.ts";

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const listOf = (table: Record<string, string[]>, name: string) => (Object.hasOwn(table, name) ? table[name]! : undefined);

type Accepted = { taskId: string; from: string; to: string; actions: string[]; agents: string[]; depth: number };

export function createRouter(config: RouterConfig): Router {
  const { maxDepth, maxMessagesPerTask, maxAgeMs, now } = config;
  for (const limit of [maxDepth, maxMessagesPerTask, maxAgeMs]) if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error("上限必須是正整數");
  const { keys, routes, starters } = structuredClone({ keys: config.keys, routes: config.routes, starters: config.starters });
  const accepted = new Map<string, Accepted>();
  const tasks = new Map<string, { status: "running" | "aborted"; count: number }>();
  const stopped = new Set<string>();
  let allStopped = false;

  const isValid = (m: Signed) =>
    [m.id, m.taskId, m.from, m.to, m.body].every(isText) && (m.parentId === null || isText(m.parentId)) &&
    Array.isArray(m.actions) && m.actions.every(isText) && Number.isFinite(m.sentAt);

  const inspect = (m: Signed): Refusal | Accepted => {
    if (allStopped || stopped.has(m.from) || stopped.has(m.to) || tasks.get(m.taskId)?.status === "aborted") return "stopped";
    if (!isValid(m)) return "invalid";
    if (!Object.hasOwn(keys, m.from) || !verify(m, keys[m.from]!)) return "signature";
    if (!listOf(routes, m.from)?.includes(m.to)) return "route";
    const age = now() - m.sentAt;
    if (age < 0 || age >= maxAgeMs) return "stale";
    if (accepted.has(m.id)) return "replay";

    // 鏈和深度都從自己的紀錄推算，不看訊息自己怎麼說
    const parent = m.parentId === null ? undefined : accepted.get(m.parentId);
    const allowed = m.parentId === null ? listOf(starters, m.from) : parent?.actions;
    if (!allowed) return "parent";
    if (parent ? parent.taskId !== m.taskId || parent.to !== m.from : tasks.has(m.taskId)) return "parent";
    if (!m.actions.every((action) => allowed.includes(action))) return "escalation";
    const agents = parent?.agents ?? [m.from];
    if (agents.includes(m.to)) return "cycle";
    const depth = (parent?.depth ?? 0) + 1;
    if (depth > maxDepth) return "too_deep";
    if ((tasks.get(m.taskId)?.count ?? 0) >= maxMessagesPerTask) return "budget";
    return { taskId: m.taskId, from: m.from, to: m.to, actions: [...m.actions], agents: [...agents, m.to], depth };
  };

  return {
    receive(message): Decision {
      const result = inspect(message);
      if (typeof result === "string") return { accepted: false, reason: result };
      accepted.set(message.id, result);
      tasks.set(result.taskId, { status: "running", count: (tasks.get(result.taskId)?.count ?? 0) + 1 });
      return { accepted: true };
    },
    stop(agent) {
      if (agent === undefined) allStopped = true;
      else if (Object.hasOwn(keys, agent)) stopped.add(agent);
      else throw new Error(`沒有這個 agent：${agent}`);
      for (const m of accepted.values()) {
        if (agent === undefined || m.from === agent || m.to === agent) tasks.get(m.taskId)!.status = "aborted";
      }
    },
    tasks: () => Object.fromEntries([...tasks].map(([id, { status }]) => [id, status])),
  };
}

export function reviewForm(form: unknown, rules: { actions: string[]; trustedSources: string[] }): FormProblem[] {
  const { action, targets, impact, reversible, change, evidence } = (form ?? {}) as Partial<ApprovalForm>;
  const passed: Record<FormProblem, boolean> = {
    action: isText(action) && rules.actions.includes(action),
    targets: Array.isArray(targets) && targets.length > 0 && targets.every((t) => isText(t) && !t.includes("*")) && new Set(targets).size === targets.length,
    impact: Array.isArray(targets) && impact?.count === targets.length && Number.isSafeInteger(impact.amount) && impact.amount >= 0,
    reversible: typeof reversible === "boolean",
    change: isText(change?.before) && isText(change.after) && change.before !== change.after,
    evidence: Array.isArray(evidence) && evidence.some((e) => rules.trustedSources.includes(e?.source) && isText(e.ref)),
  };
  return (Object.keys(passed) as FormProblem[]).filter((name) => !passed[name]);
}
