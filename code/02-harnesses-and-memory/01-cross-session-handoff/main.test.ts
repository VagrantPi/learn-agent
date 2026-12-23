import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { Workspace } from "../../shared/workspace.ts";
import { blindRelay, FEATURES, handoffRelay, INIT, initialize, PLAN, PROGRESS, readFeatures, session, startServer, works } from "./main.ts";

test("虛擬工作區：reset 回到上一個 checkpoint，之前的 checkpoint 不受影響", () => {
  const ws = new Workspace();
  ws.write("a", "1");
  ws.commit("一");
  ws.write("a", "2");
  ws.write("b", "新檔案");
  assert.deepEqual(ws.status(), ["a", "b"]);
  ws.reset();
  assert.deepEqual([ws.read("a"), ws.exists("b"), ws.status()], ["1", false, []]);
  ws.remove("a");
  assert.deepEqual(ws.status(), ["a"]);
});

test("初始化留下三個檔案與第一個 checkpoint，功能一律從未通過開始", () => {
  const ws = new Workspace();
  initialize(ws, PLAN);
  for (const path of [FEATURES, PROGRESS, INIT]) assert.ok(ws.exists(path));
  assert.ok(readFeatures(ws).every((f) => !f.passes));
  assert.deepEqual(ws.status(), []);
  assert.equal(ws.log().length, 1);
});

test("每個 session 都從空白的 context 開始", async () => {
  const ws = new Workspace();
  const llm = fakeLlm("好");
  await session(fakeLlm("第一個"), ws, "甲");
  await session(llm, ws, "乙");
  assert.deepEqual(llm.requests[0]!.messages, [{ role: "user", content: "乙" }]);
});

test("沒有交接：最後宣稱完成，但服務啟動不了，做好的也被蓋掉", async () => {
  const { ws, said } = await blindRelay();
  assert.match(said.at(-1)!, /完成/);
  assert.deepEqual(PLAN.filter((f) => works(ws, f.id)), []);
  assert.throws(() => startServer(ws), /create[\s\S]*status/);
});

test("有交接：紀錄和實際狀況一致，而且沒有留下未提交的變更", async () => {
  const { ws } = await handoffRelay();
  for (const f of readFeatures(ws)) assert.equal(f.passes, works(ws, f.id));
  assert.equal(readFeatures(ws).filter((f) => f.passes).length, 2);
  assert.match(ws.read(PROGRESS), /下一步：status\n.*下一步：download$/);
  assert.deepEqual(ws.status(), []);
  assert.match(startServer(ws), /正常/);
});
