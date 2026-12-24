import type { Answer, Review, Rules, RunSummary, Suites, Trial } from "./exercise.ts";

const positiveInteger = (name: string, value: number) => {
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} 必須是正整數`);
};
const unique = (ids: string[]) => {
  if (new Set(ids).size !== ids.length) throw new Error("題目重複");
};

export function summarize(taskIds: string[], trials: Trial[], k: number): RunSummary {
  positiveInteger("k", k);
  if (taskIds.length === 0) throw new Error("沒有題目，算不出結果");
  unique(taskIds);
  const stranger = trials.find((t) => !taskIds.includes(t.taskId));
  if (stranger) throw new Error(`不認識的題目 ${stranger.taskId}`);

  const tasks = taskIds.map((id) => {
    const used = trials.filter((t) => t.taskId === id).slice(0, k);
    if (used.length < k) throw new Error(`${id} 只有 ${used.length} 個 trial，需要 ${k} 個`);
    const count = (status: Trial["status"]) => used.filter((t) => t.status === status).length;
    const [passed, failed, errors] = [count("pass"), count("fail"), count("error")];
    const passAtK: Answer = passed > 0 ? true : errors > 0 ? null : false;
    const passHatK: Answer = failed > 0 ? false : errors > 0 ? null : true;
    return { id, passed, failed, errors, passAtK, passHatK };
  });
  return { k, tasks };
}

export function review(suites: Suites, history: RunSummary[], { runs, minPassRate }: Rules): Review {
  positiveInteger("runs", runs);
  if (!(minPassRate > 0 && minPassRate <= 1)) throw new Error("minPassRate 必須大於 0，最多 1");
  unique([...suites.capability, ...suites.regression]);

  const recent = history.slice(-runs);
  const ready = (id: string) => {
    if (recent.length < runs) return false;
    const results = recent.map((run) => run.tasks.find((t) => t.id === id));
    let passed = 0;
    let total = 0;
    for (const r of results) {
      if (!r || r.errors > 0) return false;
      passed += r.passed;
      total += r.passed + r.failed;
    }
    return passed / total >= minPassRate;
  };
  const latest = (id: string) => history.at(-1)?.tasks.find((t) => t.id === id);

  const graduated = suites.capability.filter(ready);
  const regressed = suites.regression.filter((id) => (latest(id)?.failed ?? 0) > 0);
  const unverified = suites.regression.filter((id) => {
    const r = latest(id);
    return !r || (r.failed === 0 && r.errors > 0);
  });
  return {
    suites: { capability: suites.capability.filter((id) => !graduated.includes(id)), regression: [...suites.regression, ...graduated] },
    graduated,
    regressed,
    unverified,
  };
}
