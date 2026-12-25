import type { Blocker, Hosted, Report, SelfHosted, Warning, Workload } from "./exercise.ts";
import { MOSTLY_IDLE_PERCENT, NEARLY_FULL_PERCENT } from "./exercise.ts";

const check = (name: string, value: number, min = 1, max = Infinity) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} 要是 ${min} 以上${max === Infinity ? "" : `、${max} 以下`}的整數`);
};
const pick = <T>(rules: [T, boolean][]): T[] => rules.filter(([, applies]) => applies).map(([name]) => name);

export function assess(workload: Workload, option: Hosted | SelfHosted): Report {
  const { maxInputTokens, maxOutputTokens, concurrency, restrictedData } = workload;
  check("maxInputTokens", maxInputTokens);
  check("maxOutputTokens", maxOutputTokens);
  check("concurrency", concurrency);
  check("contextLimit", option.contextLimit);
  const tokens = maxInputTokens + maxOutputTokens;

  let kvMBPerRequest: number | null = null;
  let capacity: number;
  if (option.kind === "hosted") {
    check("concurrencyLimit", option.concurrencyLimit);
    capacity = option.concurrencyLimit;
  } else {
    for (const key of ["gpus", "gpuMemoryMB", "weightsMB", "kvKBPerToken"] as const) check(key, option[key]);
    check("reserveMB", option.reserveMB, 0);
    check("busyPercent", option.busyPercent, 0, 100);
    kvMBPerRequest = Math.ceil((tokens * option.kvKBPerToken) / 1024);
    const free = option.gpuMemoryMB - option.weightsMB - option.reserveMB;
    capacity = Math.max(0, Math.floor(free / kvMBPerRequest)) * option.gpus;
  }

  const own = option.kind === "self-hosted" ? option : null;
  const enough = concurrency <= capacity;
  const blockers = pick<Blocker>([
    ["context-exceeded", tokens > option.contextLimit],
    ["data-not-allowed", option.kind === "hosted" && restrictedData && !option.approvedForRestrictedData],
    ["license-not-allowed", own !== null && !own.licenseAllowsUse],
    ["model-does-not-fit", capacity === 0],
    ["not-enough-capacity", capacity > 0 && !enough],
  ]);
  const warnings = pick<Warning>([
    ["eval-not-rerun", own !== null && own.quantized && !own.evalRerun],
    ["nearly-full", enough && concurrency * 100 > capacity * NEARLY_FULL_PERCENT],
    ["mostly-idle", own !== null && own.busyPercent < MOSTLY_IDLE_PERCENT],
    ["no-on-call", own !== null && !own.hasOnCall],
  ]);
  return { ready: blockers.length === 0, kvMBPerRequest, capacity, blockers, warnings };
}
