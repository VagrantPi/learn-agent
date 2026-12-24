import type { Coverage, Mode, Review } from "./exercise.ts";

const hasDuplicate = (items: string[]) => new Set(items).size !== items.length;

export function checkCoverage(traceIds: string[], modes: Mode[], reviews: Review[]): Coverage {
  if (traceIds.length === 0) throw new Error("沒有任何 trace");
  if (hasDuplicate(traceIds)) throw new Error("trace id 重複");
  const names = new Set(modes.map((m) => m.name));
  if (names.size !== modes.length) throw new Error("分類名稱重複");

  const expected = new Set(traceIds);
  const seen = new Set<string>();
  for (const { traceId } of reviews) {
    if (!expected.has(traceId)) throw new Error(`審查了不在清單裡的 trace：${traceId}`);
    if (seen.has(traceId)) throw new Error(`審查了兩次：${traceId}`);
    seen.add(traceId);
  }
  return {
    unreviewed: traceIds.filter((id) => !seen.has(id)),
    unlabeled: reviews.filter((r) => r.verdict === "fail" && r.modes.length === 0).map((r) => r.traceId),
    contradictory: reviews.filter((r) => r.verdict === "pass" && r.modes.length > 0).map((r) => r.traceId),
    unknown: reviews.flatMap((r) => [...new Set(r.modes)].filter((mode) => !names.has(mode)).map((mode) => ({ traceId: r.traceId, mode }))),
  };
}

export function summarize(traceIds: string[], modes: Mode[], reviews: Review[]) {
  const problems = Object.entries(checkCoverage(traceIds, modes, reviews)).filter(([, items]) => items.length > 0).map(([name]) => name);
  if (problems.length > 0) throw new Error(`審查還沒完成：${problems.join("、")}`);

  const failed = reviews.filter((r) => r.verdict === "fail").length;
  const rows = modes.map(({ name, severity }) => {
    const count = reviews.filter((r) => r.modes.includes(name)).length;
    return { mode: name, count, shareOfFailed: failed === 0 ? 0 : count / failed, shareOfAll: count / traceIds.length, priority: count * severity };
  });
  return { traces: traceIds.length, failed, rows: rows.sort((a, b) => b.priority - a.priority) };
}

export function isSaturated(reviews: Review[], window: number): boolean {
  if (!Number.isInteger(window) || window < 1) throw new Error("window 必須是正整數");
  if (reviews.length <= window) return false;
  const known = new Set(reviews.slice(0, -window).flatMap((r) => r.modes));
  return reviews.slice(-window).every((r) => r.modes.every((mode) => known.has(mode)));
}
