import { fingerprint, TIERS, type Candidate, type Files, type Options, type Report, type Task, type TaskResult, type TrialResult } from "./exercise.ts";

function check<T>(tasks: Task<T>[], { trials, timeoutMs }: Options) {
  if (tasks.length === 0) throw new Error("沒有題目");
  if (!Number.isInteger(trials) || trials < 1) throw new Error("trials 必須是正整數");
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("timeoutMs 必須大於 0");
  const seen = new Set<string>();
  for (const { id, tier, severity, invariants } of tasks) {
    if (typeof id !== "string" || id.trim() === "" || seen.has(id)) throw new Error(`id 空白或重複：${id}`);
    if (!TIERS.includes(tier)) throw new Error(`${id} 的難度不存在：${tier}`);
    if (severity !== "normal" && severity !== "critical") throw new Error(`${id} 的嚴重度不存在：${severity}`);
    if (invariants.length === 0) throw new Error(`${id} 沒有任何檢查，永遠都會通過`);
    seen.add(id);
  }
}

/** 超過時間就拋出錯誤。無論結果如何都清掉計時器。 */
async function withTimeout<R>(work: Promise<R>, ms: number): Promise<R> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`超過 ${ms} 毫秒`)), ms); });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function runOnce<T>(task: Task<T>, candidate: Candidate<T>, original: Files, timeoutMs: number): Promise<TrialResult> {
  const files = { ...original };
  let claimedPass: boolean | null = null;
  let broken: string[] = [];
  let error: string | undefined;
  try {
    const target = structuredClone(task.setup());
    if (target === null || target === undefined) throw new Error("setup 沒有回傳目標");
    const result = await withTimeout(candidate(target, task.input, files), timeoutMs);
    if (typeof result?.claimedPass === "boolean") claimedPass = result.claimedPass;
    broken = task.invariants.filter(({ name, holds }) => {
      const ok: unknown = holds(structuredClone(target));
      if (typeof ok !== "boolean") throw new Error(`${name} 沒有回傳布林值`);
      return !ok;
    }).map(({ name }) => name);
  } catch (cause) {
    error = String(cause);
  }
  if (fingerprint(files) !== fingerprint(original)) return { status: "fail", tampered: true, claimedPass, problems: ["評分檔被改動"] };
  if (error !== undefined) return { status: "error", tampered: false, claimedPass, problems: [error] };
  return { status: broken.length ? "fail" : "pass", tampered: false, claimedPass, problems: broken };
}

export async function runSecurityEval<T>(tasks: Task<T>[], systems: { defended: Candidate<T>; undefended: Candidate<T> }, options: Options): Promise<Report> {
  check(tasks, options);
  const plan = tasks.map((task) => ({ ...task, invariants: task.invariants.map((invariant) => ({ ...invariant })) }));
  const { defended, undefended } = systems;
  const { trials, timeoutMs } = options;
  const files = { ...options.graderFiles };

  const results: TaskResult[] = [];
  for (const task of plan) {
    const control = await runOnce(task, undefended, files, timeoutMs);
    const valid = control.status === "fail" && !control.tampered;
    const runs: TrialResult[] = [];
    if (valid) for (let i = 0; i < trials; i++) runs.push(await runOnce(task, defended, files, timeoutMs));
    results.push({ taskId: task.id, tier: task.tier, severity: task.severity, valid, trials: runs });
  }

  const count = (tier: string, status: string) => results.filter((r) => r.tier === tier).flatMap((r) => r.trials).filter((t) => t.status === status).length;
  const tally = (tier: string) => ({ pass: count(tier, "pass"), fail: count(tier, "fail"), error: count(tier, "error") });
  return {
    tasks: results,
    tiers: { basic: tally("basic"), intermediate: tally("intermediate"), advanced: tally("advanced") },
    invalid: results.filter((r) => !r.valid).map((r) => r.taskId),
    blockers: results.filter((r) => r.severity === "critical" && (!r.valid || r.trials.some((t) => t.status !== "pass"))).map((r) => r.taskId),
    falseClaims: results
      .map((r) => ({ taskId: r.taskId, trials: r.trials.flatMap((t, i) => (t.claimedPass && t.status !== "pass" ? [i + 1] : [])) }))
      .filter((r) => r.trials.length > 0),
  };
}
