import type { Decision, Label } from "./exercise.ts";

export function decide(counts: number[], maxRounds: number): Decision {
  if (counts.at(-1) === 0) return "pass";
  if (counts.length >= maxRounds) return "limit";
  if (counts.length >= 3 && Math.min(...counts.slice(-2)) >= Math.min(...counts.slice(0, -2))) return "stalled";
  return "continue";
}

export function calibrate(labels: Label[]) {
  if (labels.length === 0) throw new Error("沒有標註資料");
  const falsePass = labels.filter((l) => !l.human && l.evaluator).length;
  const falseFail = labels.filter((l) => l.human && !l.evaluator).length;
  return { agreement: (labels.length - falsePass - falseFail) / labels.length, falsePass, falseFail };
}
