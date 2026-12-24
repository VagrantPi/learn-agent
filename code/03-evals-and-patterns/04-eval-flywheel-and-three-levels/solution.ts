import type { Online, Release, Report } from "./exercise.ts";

export async function evaluate(release: Release): Promise<Report> {
  const { cases, outputs, baseline, candidate, checks, minSoftRate, judge } = release;
  if (cases.length === 0) throw new Error("沒有任何案例，什麼都會通過");
  if (new Set(cases).size !== cases.length) throw new Error("案例 id 重複");
  if (baseline === candidate) throw new Error("不能和自己比較");
  if (!(minSoftRate >= 0 && minSoftRate <= 1)) throw new Error("minSoftRate 必須在 0 到 1 之間");
  for (const version of [baseline, candidate]) {
    if (!Object.hasOwn(outputs, version)) throw new Error(`沒有版本 ${version} 的輸出`);
    for (const id of cases) if (!Object.hasOwn(outputs[version]!, id)) throw new Error(`版本 ${version} 缺少案例 ${id}`);
  }
  const copy = (version: string, id: string) => structuredClone(outputs[version]![id]!);

  const hardFailures: Report["hardFailures"] = [];
  let softPassed = 0;
  let softTotal = 0;
  for (const caseId of cases) {
    for (const { name, hard, check } of checks) {
      let ok = false;
      try {
        ok = check(copy(candidate, caseId)) === true;
      } catch {} // 檢查壞了，不能當成通過
      if (hard) {
        if (!ok) hardFailures.push({ caseId, check: name });
      } else {
        softTotal++;
        if (ok) softPassed++;
      }
    }
  }
  const softRate = softTotal === 0 ? null : softPassed / softTotal;
  if (hardFailures.length > 0 || (softRate !== null && softRate < minSoftRate)) return { stoppedAt: "level1", hardFailures, softRate, level2: null };

  const passes = async (version: string, id: string) => {
    const verdict = await judge(id, copy(version, id));
    if (verdict !== "pass" && verdict !== "fail") throw new Error(`案例 ${id} 的評分格式錯誤`);
    return verdict === "pass";
  };
  const level2 = { baselinePassed: 0, candidatePassed: 0, regressed: [] as string[], improved: [] as string[] };
  for (const id of cases) {
    const before = await passes(baseline, id);
    const after = await passes(candidate, id);
    if (before) level2.baselinePassed++;
    if (after) level2.candidatePassed++;
    if (before && !after) level2.regressed.push(id);
    if (!before && after) level2.improved.push(id);
  }
  return { stoppedAt: level2.regressed.length > 0 ? "level2" : null, hardFailures, softRate, level2 };
}

export function decide(current: Online, candidate: Online, minUsers: number) {
  if (!Number.isInteger(minUsers) || minUsers < 1) throw new Error("minUsers 必須是正整數");
  for (const { users, resolved, escalated } of [current, candidate]) {
    if ([users, resolved, escalated].some((n) => !Number.isInteger(n) || n < 0) || resolved > users || escalated > users) throw new Error("線上數字不合理");
  }
  if (current.users < minUsers || candidate.users < minUsers) return "wait";
  // 交叉相乘等於比較比例，而且沒有小數誤差
  if (candidate.escalated * current.users > current.escalated * candidate.users) return "rollback";
  if (candidate.resolved * current.users > current.resolved * candidate.users) return "ship";
  return "no_gain";
}
