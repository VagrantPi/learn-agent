import type { Report, Task, Transcript, TrialResult } from "./exercise.ts";

async function runOnce<Env>(task: Task<Env>, act: (env: Env) => Promise<Transcript>): Promise<TrialResult> {
  try {
    const env = structuredClone(await task.setup()); // setup 可能每次回傳同一個物件，所以一定要複製
    const transcript = structuredClone(await act(env));
    const problems = await task.grade(env, structuredClone(transcript));
    if (!Array.isArray(problems)) throw new Error("grade 沒有回傳陣列");
    return { status: problems.length === 0 ? "pass" : "fail", problems: [...problems], transcript };
  } catch (error) {
    return { status: "error", problems: [error instanceof Error ? error.message : String(error)], transcript: null };
  }
}

export async function runSuite<Env>(tasks: Task<Env>[], trials: number): Promise<Report> {
  if (!Number.isInteger(trials) || trials < 1) throw new Error("trials 必須是正整數");
  if (tasks.length === 0) throw new Error("沒有題目");
  if (new Set(tasks.map((t) => t.id)).size !== tasks.length) throw new Error("題目的 id 重複");

  const report: Report = { results: [], warnings: [] };
  for (const task of tasks) {
    const taskId = task.id;
    const results: TrialResult[] = [];
    report.results.push({ taskId, trials: results });

    const reference = await runOnce(task, (env) => task.reference(env));
    if (reference.status !== "pass") {
      report.warnings.push({ kind: "reference_failed", taskId });
      continue;
    }
    for (let trial = 1; trial <= trials; trial++) results.push(await runOnce(task, (env) => task.agent(env, trial)));

    const has = (status: TrialResult["status"]) => results.some((r) => r.status === status);
    if (!has("pass") && has("fail")) report.warnings.push({ kind: "never_passed", taskId });
    const mismatched = results.flatMap((r, i) => (r.transcript && r.transcript.claimsDone !== (r.status === "pass") ? [i + 1] : []));
    if (mismatched.length > 0) report.warnings.push({ kind: "claim_mismatch", taskId, trials: mismatched });
  }
  return report;
}
