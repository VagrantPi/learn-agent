import assert from "node:assert/strict";
import test from "node:test";
import { checkModes, demo, FIXED, listNotes, NOTES, TRACES } from "./main.ts";

test("每一筆 trace 都審查過，沒問題的也明確寫了 null", () => {
  assert.deepEqual(Object.keys(NOTES), TRACES.map((t) => t.id));
});

test("模型的提案漏了一則，程式抓得到；真人補一類之後就完整", async () => {
  const { proposalProblems, fixedProblems } = await demo();
  assert.deepEqual([proposalProblems, fixedProblems], [["沒有歸類：t05-1"], []]);
});

test("重複歸類和編出來的筆記也抓得到", () => {
  const broken = [...FIXED, { name: "其他", definition: "…", noteIds: ["t08-1", "t99-1"] }];
  assert.deepEqual(checkModes(broken, listNotes()), ["重複歸類：t08-1", "沒有這則筆記：t99-1"]);
});

test("一筆 trace 可以算進兩種，所以件數加起來比失敗的筆數多", async () => {
  const { table } = await demo();
  assert.deepEqual([table.reviewed, table.failed], [12, 7]);
  assert.deepEqual(table.rows.map((r) => [r.name, r.count]), [["該轉真人沒有轉", 3], ["日期算錯", 2], ["說了沒做的事", 2], ["沒確認能不能送", 1]]);
  assert.equal(table.rows.reduce((sum, r) => sum + r.count, 0), 8);
});

test("模型只看到筆記，由真人先讀 trace", async () => {
  const sent = JSON.stringify((await demo()).request);
  assert.match(sent, /t11-2/);
  assert.doesNotMatch(sent, /reschedule/);
});
