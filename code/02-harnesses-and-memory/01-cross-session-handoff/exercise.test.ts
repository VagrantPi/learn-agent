import assert from "node:assert/strict";
import test from "node:test";
import { Workspace } from "../../shared/workspace.ts";
import type { Briefing } from "./exercise.ts";
import { FEATURES, finished, halfDone, initialize, PLAN, PROGRESS, readFeatures, sourcePath, works } from "./main.ts";

const { closeSession, openSession, runRelay }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

function project() {
  const ws = new Workspace();
  initialize(ws, PLAN);
  return ws;
}
const build = (ws: Workspace, id: string) => ws.write(sourcePath(id), finished(id));
const report = (id: string) => ({ id, summary: `${id} 做好了`, next: "做下一項" });

test("1. 開工：沒初始化就報錯；初始化後，目標是第一個沒通過的功能", () => {
  assert.throws(() => openSession(new Workspace(), works), /初始化/);
  const ws = project();
  const first = openSession(ws, works);
  assert.deepEqual([first.mode, first.target?.id, first.discarded, first.reopened], ["work", "create", [], []]);
  assert.match(first.recent[0]!, /初始化/);

  build(ws, "create");
  closeSession(ws, works, report("create"));
  const second = openSession(ws, works);
  assert.equal(second.target?.id, "status", "做完的不要重做");
  assert.match(second.progress, /create 做好了/);
  assert.match(second.recent[0]!, /create/);
});

test("2. 開工：上次沒提交的變更要還原，並說出是哪些檔案", () => {
  const ws = project();
  ws.write(sourcePath("create"), halfDone("create"));
  const briefing = openSession(ws, works);
  assert.deepEqual(briefing.discarded, ["src/create.ts"]);
  assert.ok(!ws.exists("src/create.ts"));
  assert.deepEqual(ws.status(), []);
});

test("3. 開工：紀錄說通過但實際壞掉，要先修，不做新功能", () => {
  const ws = project();
  for (const id of ["create", "status"]) { build(ws, id); closeSession(ws, works, report(id)); }
  ws.write(sourcePath("create"), halfDone("create"));
  ws.commit("有人直接改了 create");
  const briefing = openSession(ws, works);
  assert.deepEqual([briefing.mode, briefing.target?.id, briefing.reopened], ["repair", "create", ["create"]]);
  assert.equal(briefing.target?.passes, false);
  assert.deepEqual(readFeatures(ws).map((f) => f.passes), [false, true, false]);
  assert.deepEqual(ws.status(), [], "重新開啟也要留下 checkpoint");
});

test("4. 收工：沒通過、弄壞別的、或沒寫交接，都不能提交", () => {
  const ws = project();
  build(ws, "create");
  closeSession(ws, works, report("create"));
  const [list, notes, commits] = [ws.read(FEATURES), ws.read(PROGRESS), ws.log().length];

  assert.throws(() => closeSession(ws, works, report("status")), /status/);
  assert.throws(() => closeSession(ws, works, report("nope")), /nope/);
  build(ws, "status");
  assert.throws(() => closeSession(ws, works, { ...report("status"), next: " " }), Error);
  ws.write(sourcePath("create"), halfDone("create"));
  assert.throws(() => closeSession(ws, works, report("status")), /create/);
  assert.deepEqual([ws.read(FEATURES), ws.read(PROGRESS), ws.log().length], [list, notes, commits]);

  build(ws, "create");
  closeSession(ws, works, report("status"));
  assert.deepEqual(ws.status(), []);
  assert.match(ws.log(1)[0]!, /status/);
  assert.match(ws.read(PROGRESS), /create[\s\S]*status 做好了[\s\S]*做下一項/);
});

test("5. 接力：中途中斷或謊報完成，下一個 session 都接得下去", async () => {
  const ws = project();
  const seen: Briefing[] = [];
  const result = await runRelay({
    ws, check: works, maxSessions: 10,
    worker: async (briefing) => {
      seen.push(briefing);
      const id = briefing.target!.id;
      if (seen.length === 2) { ws.write(sourcePath(id), halfDone(id)); throw new Error("context 用完"); }
      if (seen.length === 4) return { summary: "完成", next: "無" }; // 什麼都沒做
      build(ws, id);
      return { summary: `${id} 做好了`, next: "做下一項" };
    },
  });
  assert.deepEqual(result, {
    status: "complete",
    sessions: [
      { id: "create", outcome: "done" }, { id: "status", outcome: "failed" }, { id: "status", outcome: "done" },
      { id: "download", outcome: "failed" }, { id: "download", outcome: "done" },
    ],
  });
  assert.deepEqual(seen[2]!.discarded, ["src/status.ts"]);
  assert.ok(PLAN.every((f) => works(ws, f.id)));
});

test("6. 接力：session 用完就暫停，之後可以繼續", async () => {
  const ws = project();
  const relay = { ws, check: works, worker: async ({ target }: Briefing) => { build(ws, target!.id); return { summary: "好了", next: "下一項" }; } };
  const first = await runRelay({ ...relay, maxSessions: 1 });
  assert.deepEqual(first, { status: "paused", sessions: [{ id: "create", outcome: "done" }] });
  const second = await runRelay({ ...relay, maxSessions: 2 });
  assert.deepEqual([second.status, second.sessions.map((s) => s.id)], ["complete", ["status", "download"]]);
});
