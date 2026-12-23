import assert from "node:assert/strict";
import test from "node:test";
import { bigBang, FEATURES, incremental, markPassing, readList, score, startProject, verifyEndToEnd } from "./main.ts";

test("一次全做：宣稱全部完成，單元檢查也都過，實際只有最後一項能用", async () => {
  assert.deepEqual(score((await bigBang()).ws), { claimed: 4, unit: 4, actual: 1, total: 4 });
});

test("逐項推進：宣稱的和實際的一致，每項功能一個 checkpoint", async () => {
  const { ws, history } = await incremental();
  assert.deepEqual(score(ws), { claimed: 4, unit: 4, actual: 4, total: 4 });
  assert.equal(ws.log().length, 5);
  assert.equal(history.filter((h) => h.includes("已還原")).length, 1);
});

test("沒通過驗證，就不能標記完成，而且會還原", async () => {
  const ws = startProject();
  ws.write("src/create.ts", "");
  await assert.rejects(async () => markPassing(ws, verifyEndToEnd).run({ id: "create" }), /已還原[\s\S]*order_id/);
  assert.equal(readList(ws)[0]!.passes, false);
  assert.ok(!ws.exists("src/create.ts"));
});

test("弄壞已完成的功能，也不能標記完成", async () => {
  const ws = startProject();
  const mark = (id: string) => markPassing(ws, verifyEndToEnd).run({ id });
  ws.write("src/create.ts", "");
  ws.write("src/schema.json", '["order_id"]');
  await mark("create");
  ws.write("src/status.ts", "");
  ws.write("src/schema.json", '["state"]');
  await assert.rejects(async () => mark("status"), /create：執行時出錯/);
  assert.equal(verifyEndToEnd(ws, FEATURES[0]!), undefined, "還原後 create 仍然正常");
});

test("工具只收 id，改不到規格；id 錯誤時列出可用的值", async () => {
  const ws = startProject();
  const tool = markPassing(ws, () => undefined);
  await tool.run({ id: "create", description: "改簡單一點" });
  assert.equal(readList(ws)[0]!.description, FEATURES[0]!.description);
  await assert.rejects(async () => tool.run({ id: "nope" }), /create、status/);
});
