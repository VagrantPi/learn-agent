import type { Eval, Log, Pick, Plan, Quota, Schedule } from "./exercise.ts";

const isCount = (n: number) => Number.isInteger(n) && n >= 0;

export function pickBatch(logs: Log[], reviewed: ReadonlySet<string>, quota: Quota, random: () => number): Pick[] {
  if (![quota.random, quota.feedback, quota.flagged, quota.longest].every(isCount)) throw new Error("名額必須是 0 以上的整數");
  if (quota.random < 1) throw new Error("每一批都要有隨機的紀錄");
  if (new Set(logs.map((l) => l.id)).size !== logs.length) throw new Error("紀錄的 id 重複");

  let pool = logs.filter((l) => !reviewed.has(l.id));
  const picks: Pick[] = [];
  const take = (log: Log, reason: keyof Quota) => {
    picks.push({ id: log.id, reason });
    pool = pool.filter((l) => l.id !== log.id);
  };
  const takeRandom = (n: number) => {
    for (let i = 0; i < n && pool.length > 0; i++) take(pool[Math.floor(random() * pool.length)]!, "random");
  };

  takeRandom(quota.random);
  const targeted = {
    feedback: () => pool.filter((l) => l.feedback === "down"),
    flagged: () => pool.filter((l) => l.flagged),
    longest: () => [...pool].sort((a, b) => b.turns - a.turns),
  };
  let unused = 0;
  for (const reason of ["feedback", "flagged", "longest"] as const) {
    const chosen = targeted[reason]().slice(0, quota[reason]);
    for (const log of chosen) take(log, reason);
    unused += quota[reason] - chosen.length;
  }
  takeRandom(unused);
  return picks;
}

export function planEvals(evals: Eval[], runs: number): Plan[] {
  if (!Number.isInteger(runs) || runs < 1) throw new Error("runs 必須是正整數");
  if (new Set(evals.map((e) => e.name)).size !== evals.length) throw new Error("eval 名稱重複");
  if (evals.some((e) => e.history.some((h) => !isCount(h.passed) || !isCount(h.total) || h.passed > h.total))) throw new Error("歷史紀錄的數字不合理");

  return evals.map(({ name, kind, impact, triggered, history }) => {
    const saturated = history.length >= runs && history.slice(-runs).every((h) => h.total > 0 && h.passed === h.total);
    const schedule = (): Schedule => {
      if (kind === "assertion") return "every_change";
      if (!triggered) return "prove_first";
      if (impact === "low") return "rare_or_retire";
      if (!saturated) return "nightly";
      return impact === "high" ? "every_release" : "rare_or_retire";
    };
    return { name, schedule: schedule(), makeHarder: kind === "judge" && triggered && saturated };
  });
}
