import type { Check, FeedbackEvent, Options, Result, ReviewItem } from "./exercise.ts";

type Checked = { end: "pass" | "block" | "retry" | "broken"; text: string; reason: string };

/** 依序執行檢查。任何看不懂的情況都是 broken，不會變成 pass。 */
async function runChecks(checks: Check[], start: string, reasons: string[]): Promise<Checked> {
  let text = start;
  for (const { name, run } of checks) {
    const verdict = await Promise.resolve().then(() => run(text)).catch(() => null);
    const action = verdict?.action;
    if (action === "pass") continue;
    if (action === "redact") {
      reasons.push(`${name}：${verdict!.reason}`);
      text = verdict!.text;
    } else if (action === "block" || action === "retry") {
      reasons.push(`${name}：${verdict!.reason}`);
      return { end: action, text, reason: verdict!.reason };
    } else {
      reasons.push(`${name}：檢查失敗`);
      return { end: "broken", text, reason: "檢查失敗" };
    }
  }
  return { end: "pass", text, reason: "" };
}

export async function guard({ input, inputChecks, model, outputChecks, maxAttempts }: Options): Promise<Result> {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new Error("maxAttempts 必須是正整數");
  const reasons: string[] = [];
  let modelCalls = 0;
  const stop = (status: Result["status"], text: string | null = null): Result => ({ status, text, modelCalls, reasons });

  // 輸入檢查沒有「重試」可言，換成看不懂的動作來處理
  const strict = inputChecks.map(({ name, run }) => ({ name, run: async (text: string) => {
    const verdict = await run(text);
    if (verdict.action === "retry") throw new Error("輸入檢查不能要求重試");
    return verdict;
  } }));
  const before = await runChecks(strict, input, reasons);
  if (before.end === "block") return stop("blocked");
  if (before.end !== "pass") return stop("fallback");

  let feedback: string | null = null;
  while (modelCalls < maxAttempts) {
    modelCalls++;
    let raw: string;
    try {
      raw = await model(before.text, feedback);
    } catch {
      reasons.push("model：呼叫失敗");
      continue;
    }
    const after = await runChecks(outputChecks, raw, reasons);
    if (after.end === "pass") return stop("answered", after.text);
    if (after.end !== "retry") return stop("fallback");
    feedback = after.reason;
  }
  return stop("fallback");
}

export function reviewQueue(events: FeedbackEvent[]): ReviewItem[] {
  const traces = new Map<string, { votes: Map<string, string>; implicit: Set<string> }>();
  for (const { traceId, userId, kind } of events) {
    const trace = traces.get(traceId) ?? { votes: new Map<string, string>(), implicit: new Set<string>() };
    traces.set(traceId, trace);
    if (kind === "thumbs_up" || kind === "thumbs_down") trace.votes.set(userId, kind);
    else if (kind === "regenerated" || kind === "ignored") trace.implicit.add(userId);
    else if (kind !== "accepted") throw new Error(`看不懂的回饋：${String(kind)}`);
  }
  return [...traces]
    .map(([traceId, { votes, implicit }]) => ({ traceId, explicitDown: [...votes.values()].filter((v) => v === "thumbs_down").length, implicitDown: implicit.size }))
    .filter((item) => item.explicitDown + item.implicitDown > 0)
    .sort((a, b) => b.explicitDown - a.explicitDown || b.implicitDown - a.implicitDown);
}
