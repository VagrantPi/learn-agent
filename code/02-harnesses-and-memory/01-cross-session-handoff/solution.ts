import type { Workspace } from "../../shared/workspace.ts";
import type { Briefing, Check, Relay, Report } from "./exercise.ts";
import { FEATURES, PROGRESS, readFeatures, writeFeatures } from "./main.ts";

export function openSession(ws: Workspace, check: Check): Briefing {
  if (!ws.exists(FEATURES) || ws.log().length === 0) throw new Error("專案還沒初始化，請先執行 initializer");

  const discarded = ws.status();
  if (discarded.length) ws.reset();

  // 不相信紀錄，實際測一次
  const reopened = readFeatures(ws).filter((f) => f.passes && !check(ws, f.id)).map((f) => f.id);
  if (reopened.length) {
    writeFeatures(ws, readFeatures(ws).map((f) => (reopened.includes(f.id) ? { ...f, passes: false } : f)));
    ws.commit(`重新開啟：${reopened.join("、")} 實際測試沒有通過`);
  }

  const features = readFeatures(ws);
  const target = features.find((f) => (reopened.length ? reopened.includes(f.id) : !f.passes));
  const mode = reopened.length ? "repair" : target ? "work" : "complete";
  return { mode, target, discarded, reopened, recent: ws.log(5), progress: ws.read(PROGRESS) };
}

export function closeSession(ws: Workspace, check: Check, { id, summary, next }: Report): void {
  if (!summary.trim() || !next.trim()) throw new Error("交接要寫清楚做了什麼，以及下一步");
  const features = readFeatures(ws);
  if (!features.some((f) => f.id === id)) throw new Error(`清單裡沒有 ${id}`);
  const failing = features.filter((f) => (f.passes || f.id === id) && !check(ws, f.id)).map((f) => f.id);
  if (failing.length) throw new Error(`實際測試沒有通過：${failing.join("、")}`);

  writeFeatures(ws, features.map((f) => (f.id === id ? { ...f, passes: true } : f)));
  ws.write(PROGRESS, `${ws.read(PROGRESS)}[${id}] ${summary}。下一步：${next}\n`);
  ws.commit(`完成 ${id}：${summary}`);
}

export async function runRelay({ ws, check, worker, maxSessions }: Relay) {
  const sessions: { id: string; outcome: "done" | "failed" }[] = [];
  while (true) {
    const briefing = openSession(ws, check);
    if (!briefing.target) return { status: "complete" as const, sessions };
    if (sessions.length >= maxSessions) return { status: "paused" as const, sessions };
    const { id } = briefing.target;
    try {
      closeSession(ws, check, { id, ...(await worker(briefing)) });
      sessions.push({ id, outcome: "done" });
    } catch {
      sessions.push({ id, outcome: "failed" });
    }
  }
}
