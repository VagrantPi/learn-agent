import { mapLimit } from "../05-parallelization/solution.ts";
import type { Outcome } from "./exercise.ts";
import type { Articles, Task } from "./main.ts";

export function missedArticles(articles: Articles, tasks: Task[], pattern: RegExp): string[] {
  const planned = new Set(tasks.map((t) => t.article));
  return Object.entries(articles)
    .filter(([name, text]) => text.search(pattern) !== -1 && !planned.has(name))
    .map(([name]) => name);
}

export async function runWorkers<R>(tasks: Task[], worker: (task: Task) => Promise<R>, maxAttempts = 2): Promise<Outcome<R>> {
  const results = await mapLimit(tasks, 3, async (task) => {
    let error = "";
    for (let i = 0; i < maxAttempts; i++) {
      try {
        return { ok: true as const, task, result: await worker(task) };
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
    }
    return { ok: false as const, task, error };
  });
  return {
    done: results.filter((r) => r.ok).map(({ task, result }) => ({ task, result })),
    failed: results.filter((r) => !r.ok).map(({ task, error }) => ({ task, error })),
  };
}
