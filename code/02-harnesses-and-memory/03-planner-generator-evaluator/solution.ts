import type { Workspace } from "../../shared/workspace.ts";
import type { Outcome, ReadOnly, Roles } from "./exercise.ts";
import { reviewPath, SPEC, type Sprint } from "./main.ts";

const filled = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

export function acceptPlan(data: unknown): Sprint[] {
  if (!Array.isArray(data) || data.length === 0) throw new Error("規格至少要有一個 sprint");
  const sprints = data.map((item: unknown, i): Sprint => {
    const { id, goal } = (item ?? {}) as Partial<Sprint>;
    if (!filled(id) || !filled(goal)) throw new Error(`第 ${i + 1} 個 sprint 缺少 id 或 goal`);
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`id 只能用英文小寫、數字與 -：${id}`);
    return { id, goal };
  });
  const repeated = sprints.find((s, i) => sprints.findIndex((t) => t.id === s.id) !== i);
  if (repeated) throw new Error(`sprint id 重複：${repeated.id}`);
  return sprints;
}

export function decideReview(review: unknown): { passed: boolean; feedback: string[] } {
  const { verdict, tested, findings } = (review ?? {}) as Record<string, unknown>;
  const fail = (...feedback: string[]) => ({ passed: false, feedback });
  if (!Array.isArray(findings)) return fail("驗收結果格式錯誤：沒有 findings");
  const problems = findings.filter(filled);
  if (problems.length) return fail(...problems);
  if (findings.length) return fail("驗收列出了問題，但沒有寫內容");
  if (verdict !== "pass") return fail("驗收沒有通過，但沒有說明原因");
  if (!Array.isArray(tested) || tested.length === 0 || !tested.every(filled)) return fail("沒有實際操作的紀錄，這次驗收不算數");
  return { passed: true, feedback: [] };
}

const isApp = (path: string) => path.startsWith("app/");
const snapshot = (ws: Workspace) => new Map(ws.list().filter((p) => !isApp(p)).map((p) => [p, ws.read(p)]));

/** 把 app/ 以外的檔案恢復成 before，回傳被動過的檔名。 */
function restore(ws: Workspace, before: Map<string, string>): string[] {
  const now = snapshot(ws);
  const touched = [...new Set([...before.keys(), ...now.keys()])].filter((p) => before.get(p) !== now.get(p));
  for (const path of touched) {
    const text = before.get(path);
    if (text === undefined) ws.remove(path);
    else ws.write(path, text);
  }
  return touched;
}

export async function runHarness(ws: Workspace, request: string, roles: Roles, maxRounds = 3): Promise<Outcome> {
  if (!Number.isInteger(maxRounds) || maxRounds < 1) throw new Error("maxRounds 必須是正整數");
  const sprints = acceptPlan(await roles.plan(request));
  ws.write(SPEC, JSON.stringify(sprints, null, 2));
  ws.commit("規格");

  const view: ReadOnly = { read: (p) => ws.read(p), list: (p) => ws.list(p), exists: (p) => ws.exists(p) };
  const rounds: Record<string, number> = {};

  const attempt = async (sprint: Sprint, feedback: string[]): Promise<{ passed: boolean; feedback: string[] }> => {
    const before = snapshot(ws);
    const errors: string[] = [];
    const guard = async <T>(name: string, work: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await work();
      } catch (error) {
        errors.push(`${name} 中斷：${error instanceof Error ? error.message : String(error)}`);
        return undefined;
      }
    };
    await guard("generator", () => roles.generate(ws, structuredClone(sprint), [...feedback]));
    const touched = restore(ws, before);
    if (touched.length) errors.push(`只能修改 app/，已恢復 ${touched.join("、")}`);
    if (errors.length) return { passed: false, feedback: errors };
    const review = await guard("evaluator", () => roles.evaluate(view, structuredClone(sprint)));
    return errors.length ? { passed: false, feedback: errors } : decideReview(review);
  };

  for (const sprint of sprints) {
    let result = { passed: false, feedback: [] as string[] };
    for (let round = 1; round <= maxRounds && !result.passed; round++) {
      result = await attempt(sprint, result.feedback);
      rounds[sprint.id] = round;
      ws.write(reviewPath(sprint.id, round), JSON.stringify(result, null, 2));
    }
    if (!result.passed) return { status: "needs_human", sprint: sprint.id, feedback: result.feedback, rounds };
    ws.commit(`通過 ${sprint.id}：${sprint.goal}`);
  }
  return { status: "complete", rounds };
}
