import type { Price, Result, Usage } from "./exercise.ts";

export function passRates(results: Result[]): Record<string, number> {
  const groups = Map.groupBy(results, (r) => r.task);
  return Object.fromEntries([...groups].map(([task, runs]) => [task, runs.filter((r) => r.passed).length / runs.length]));
}

export function regressions(before: Record<string, number>, after: Record<string, number>): string[] {
  return Object.keys(before).filter((task) => (after[task] ?? -1) < before[task]!);
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) throw new Error("沒有資料");
  return values.toSorted((a, b) => a - b)[Math.ceil((p / 100) * values.length) - 1]!;
}

export function costUsd(usages: Usage[], price: Price): number {
  return usages.reduce((sum, u) =>
    sum + (u.input_tokens * price.input
      + u.output_tokens * price.output
      + (u.cache_creation_input_tokens ?? 0) * price.cacheWrite
      + (u.cache_read_input_tokens ?? 0) * price.cacheRead) / 1_000_000, 0);
}
