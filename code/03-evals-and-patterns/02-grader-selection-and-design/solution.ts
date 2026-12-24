import { isDeepStrictEqual } from "node:util";
import type { Config, Grade, HardCheck, Judgement, Trial } from "./exercise.ts";

export function outcomeHas(name: string, expected: Record<string, unknown>): HardCheck {
  return { name, check: ({ outcome }) => Object.entries(expected).every(([key, value]) => Object.hasOwn(outcome, key) && isDeepStrictEqual(outcome[key], value)) };
}

export function usedTools(name: string, names: string[]): HardCheck {
  return { name, check: ({ toolCalls }) => names.every((n) => toolCalls.some((call) => call.name === n)) };
}

const within = (value: unknown, min: number, max: number): value is number => typeof value === "number" && value >= min && value <= max;

function isJudgement(value: unknown): value is Judgement {
  if (typeof value !== "object" || value === null) return false;
  const { score, confidence } = value as Partial<Judgement>;
  return (score === "unknown" || (Number.isInteger(score) && within(score, 1, 5))) && within(confidence, 0, 1);
}

export async function grade(trial: Trial, config: Config): Promise<Grade> {
  const { checks, dimensions, minScore, minConfidence, sampled } = config;
  if (checks.length + dimensions.length === 0) throw new Error("沒有任何檢查，什麼都會通過");
  if (dimensions.some((d) => !Number.isInteger(d.weight) || d.weight < 1)) throw new Error("weight 必須是正整數");
  if (!within(minScore, 1, 5)) throw new Error("minScore 必須在 1 到 5 之間");
  if (!within(minConfidence, 0, 1)) throw new Error("minConfidence 必須在 0 到 1 之間");

  const original = structuredClone(trial);
  const result = (verdict: Grade["verdict"], problems: string[], score: number | null = null, unsure = false): Grade =>
    ({ trial: original, verdict, score, problems, needsHumanReview: unsure || sampled.has(original.id) });

  const failed: string[] = [];
  const broken: string[] = [];
  for (const { name, check } of checks) {
    try {
      if (check(structuredClone(original)) !== true) failed.push(name);
    } catch {
      broken.push(name);
    }
  }
  if (failed.length > 0) return result("fail", failed);
  if (broken.length > 0) return result("error", broken);
  if (dimensions.length === 0) return result("pass", []);

  const judged: { name: string; weight: number; value: Judgement }[] = [];
  for (const { name, weight, judge } of dimensions) {
    try {
      const value = await judge(structuredClone(original));
      if (!isJudgement(value)) throw new Error("格式錯誤");
      judged.push({ name, weight, value });
    } catch {
      broken.push(name);
    }
  }
  if (broken.length > 0) return result("error", broken);

  const unknown = judged.filter((j) => j.value.score === "unknown").map((j) => j.name);
  if (unknown.length > 0) return result("unknown", unknown, null, true);

  const totalWeight = judged.reduce((sum, j) => sum + j.weight, 0);
  const score = judged.reduce((sum, j) => sum + j.weight * (j.value.score as number), 0) / totalWeight;
  return result(score >= minScore ? "pass" : "fail", [], score, judged.some((j) => j.value.confidence < minConfidence));
}
