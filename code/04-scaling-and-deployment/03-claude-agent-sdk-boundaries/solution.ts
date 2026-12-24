import type { AuditEntry, Gate, GateOptions, HookDecision, Outcome, ToolCall } from "./exercise.ts";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const isDecision = (value: unknown): value is HookDecision => {
  const v = value as { decision?: unknown; reason?: unknown } | null | undefined;
  return v?.decision === "allow" || (v?.decision === "deny" && typeof v.reason === "string" && v.reason.trim() !== "");
};

export function createGate(options: GateOptions): Gate {
  const { maxSteps, maxOutputChars } = options;
  for (const n of [maxSteps, maxOutputChars]) if (!Number.isInteger(n) || n < 1) throw new Error("上限必須是正整數");
  const tools = { ...options.tools };
  const hooks = options.hooks.map((h) => ({ ...h, matcher: h.matcher && [...h.matcher] }));
  for (const { name, matcher } of hooks) {
    if (matcher && (matcher.length === 0 || matcher.some((t) => !Object.hasOwn(tools, t)))) throw new Error(`hook ${name} 的 matcher 沒有對應的工具`);
  }

  const entries: AuditEntry[] = [];
  let used = 0;
  const cut = (text: string) => (text.length > maxOutputChars ? `${text.slice(0, maxOutputChars)}…（已截斷，原本 ${text.length} 字）` : text);

  type Verdict = { outcome: Outcome; text: string; hook?: string; detail?: string };
  const judge = async (call: ToolCall, step: number): Promise<Verdict> => {
    if (step > maxSteps) return { outcome: "limit", text: "已達步數上限" };
    if (!Object.hasOwn(tools, call.name)) return { outcome: "unknown", text: `沒有這個工具：${call.name}` };
    for (const { name, matcher, check } of hooks) {
      if (matcher && !matcher.includes(call.name)) continue;
      const broken = (detail: string): Verdict => ({ outcome: "error", text: "安全檢查失敗，沒有執行", hook: name, detail });
      let decision: unknown;
      try {
        decision = await check(structuredClone(call));
      } catch (error) {
        return broken(messageOf(error));
      }
      if (!isDecision(decision)) return broken("hook 回傳無效");
      if (decision.decision === "deny") return { outcome: "denied", text: `被拒絕：${decision.reason}`, hook: name };
    }
    try {
      return { outcome: "ok", text: cut(await tools[call.name]!(structuredClone(call.input))) };
    } catch (error) {
      return { outcome: "failed", text: `工具失敗：${cut(messageOf(error))}` };
    }
  };

  return {
    async execute(original) {
      const call = structuredClone(original);
      const step = ++used;
      const { outcome, text, hook = null, detail = text } = await judge(call, step);
      entries.push({ step, tool: call.name, input: call.input, outcome, hook, detail });
      return { ok: outcome === "ok", text };
    },
    audit: () => structuredClone(entries).sort((a, b) => a.step - b.step),
  };
}
