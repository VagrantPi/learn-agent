import { isDeepStrictEqual } from "node:util";
import type { Workspace } from "../../shared/workspace.ts";
import type { StepResult, Worker } from "./exercise.ts";
import { LIST, readList, writeList, type Feature, type Verify } from "./main.ts";

function parseList(text: string): Feature[] | undefined {
  try {
    const data: unknown = JSON.parse(text);
    if (Array.isArray(data) && data.every((f) => typeof f === "object" && f !== null)) return data as Feature[];
  } catch {}
  return undefined;
}

export function checkListEdit(before: string, after: string): string[] {
  const old = JSON.parse(before) as Feature[];
  const list = parseList(after);
  if (!list) return ["清單不是合法的 JSON 陣列"];

  const removed = old.filter((f) => !list.some((g) => g.id === f.id)).map((f) => `不可以刪除 ${f.id}`);
  const added = list.filter((g) => !old.some((f) => f.id === g.id)).map((g) => `不可以新增 ${g.id}`);
  if (removed.length || added.length) return [...removed, ...added];
  if (!isDeepStrictEqual(list.map((f) => f.id), old.map((f) => f.id))) return ["不可以改變順序，或重複列出項目"];

  const problems = old.flatMap((f, i) => {
    const next = list[i]!;
    if (typeof next.passes !== "boolean") return [`${f.id} 的 passes 必須是 true 或 false`];
    return isDeepStrictEqual({ ...next, passes: f.passes }, f) ? [] : [`${f.id} 只能修改 passes，不可以改規格`];
  });
  const advanced = list.filter((g, i) => g.passes === true && !old[i]!.passes).map((g) => g.id);
  if (advanced.length > 1) problems.push(`一次只能完成一項，這次改了 ${advanced.join("、")}`);
  return problems;
}

export async function runStep(ws: Workspace, worker: Worker, verify: Verify, feedback: string[] = []): Promise<StepResult> {
  const dirty = ws.status();
  if (dirty.length) throw new Error(`有未提交的變更，請先處理：${dirty.join("、")}`);
  const before = ws.read(LIST);
  const list = readList(ws);
  const target = list.find((f) => !f.passes);
  if (!target) return { status: "complete" };

  const inspect = async (): Promise<string[]> => {
    try {
      await worker(structuredClone(target), feedback);
    } catch (error) {
      return [`執行中斷：${error instanceof Error ? error.message : String(error)}`];
    }
    if (!ws.exists(LIST)) return ["不可以刪除清單"];
    const problems = checkListEdit(before, ws.read(LIST));
    if (problems.length) return problems;
    const stolen = readList(ws).filter((f, i) => f.passes && !list[i]!.passes && f.id !== target.id);
    if (stolen.length) return stolen.map((f) => `這次的目標是 ${target.id}，不可以標記 ${f.id}`);
    return list.filter((f) => f.passes || f.id === target.id).map((f) => verify(ws, f)).filter((p) => p !== undefined);
  };

  const reasons = await inspect();
  if (reasons.length) {
    ws.reset();
    return { status: "rejected", id: target.id, reasons };
  }
  writeList(ws, list.map((f) => (f.id === target.id ? { ...f, passes: true } : f)));
  ws.commit(`完成 ${target.id}：${target.description}`);
  return { status: "passed", id: target.id };
}

export async function runAll(ws: Workspace, worker: Worker, verify: Verify, maxAttempts = 3) {
  let feedback: string[] = [];
  let attempts = 0;
  while (true) {
    const result = await runStep(ws, worker, verify, feedback);
    if (result.status === "complete") return { status: "complete" as const };
    if (result.status === "passed") {
      feedback = [];
      attempts = 0;
      continue;
    }
    feedback = result.reasons;
    if (++attempts >= maxAttempts) return { status: "blocked" as const, id: result.id, reasons: result.reasons };
  }
}
