import type Anthropic from "@anthropic-ai/sdk";
import { passRates, regressions } from "../../00-foundations/10-support-agent/solution.ts";
import type { Diagnosis, Summary } from "./exercise.ts";
import { runToolEval, supportTools, totalTokens, type Trial } from "./main.ts";

const blocks = (history: Anthropic.MessageParam[]) => history.flatMap((m) => (typeof m.content === "string" ? [] : m.content));
const calls = (history: Anthropic.MessageParam[]) => blocks(history).filter((b) => b.type === "tool_use");
const errors = (history: Anthropic.MessageParam[]) => blocks(history).filter((b) => b.type === "tool_result").filter((b) => b.is_error);
const passRate = (trials: Trial[]) => (trials.length === 0 ? 0 : trials.filter((t) => t.passed).length / trials.length);

export function summarize(trials: Trial[]): Summary {
  const count = (pick: typeof calls | typeof errors) => trials.reduce((sum, t) => sum + pick(t.history).length, 0);
  return { passRate: passRate(trials), toolCalls: count(calls), toolErrors: count(errors), tokens: totalTokens(trials) };
}

export function diagnose(history: Anthropic.MessageParam[]): Diagnosis {
  const seen = new Set<string>();
  const repeated: string[] = [];
  const names = new Map<string, string>();
  for (const call of calls(history)) {
    const key = `${call.name} ${JSON.stringify(call.input)}`;
    if (seen.has(key)) repeated.push(call.name);
    seen.add(key);
    names.set(call.id, call.name);
  }
  return { repeated, failed: errors(history).map((e) => `${names.get(e.tool_use_id)}：${String(e.content)}`) };
}

export function blockers(before: Trial[], after: Trial[]): string[] {
  const reasons = regressions(passRates(before), passRates(after)).map((task) => `任務退步：${task}`);
  const rate = (trials: Trial[], split: Trial["split"]) => passRate(trials.filter((t) => t.split === split));
  const heldOut = rate(after, "heldOut");
  if (rate(after, "dev") > rate(before, "dev") && after.some((t) => t.split === "heldOut") && heldOut < 1 && heldOut <= rate(before, "heldOut")) {
    reasons.push("只有開發任務變好，保留任務沒有，可能 overfit");
  }
  const growth = totalTokens(after) / totalTokens(before) - 1;
  if (growth >= 0.1) reasons.push(`token 增加 ${Math.round(growth * 100)}%`);
  return reasons;
}

export async function compareVersions() {
  const v1 = await runToolEval((world) => supportTools(world, "v1", "v1"));
  const v2 = await runToolEval((world) => supportTools(world, "v2", "v2"));
  return { v1: summarize(v1), v2: summarize(v2), blockers: blockers(v1, v2) };
}

if (import.meta.main) {
  console.log(await compareVersions());
  const [, , worst] = await runToolEval((world) => supportTools(world, "v1", "v1"));
  console.log(worst!.task, diagnose(worst!.history));
}
