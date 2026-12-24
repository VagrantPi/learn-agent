import assert from "node:assert/strict";
import test from "node:test";
import { demo, LOGS, problemsIn, sameLanguage, sampleRandom, seeded, triggers, tuples } from "./main.ts";

test("維度相乘得到所有組合，沒有重複", () => {
  assert.equal(tuples().length, 12);
  assert.equal(new Set(tuples().map((t) => JSON.stringify(t))).size, 12);
});

test("模型選錯客人，題目沒有觸發想測的情境，程式查得出來", async () => {
  const { synthetic } = await demo();
  assert.deepEqual(synthetic.filter((s) => !triggers(s)).map((s) => [s.tuple.情境, s.customerId]), [["沒有訂單", "c1"]]);
});

test("只產生輸入：每次只給一個組合，也沒有要標準答案", async () => {
  const { requests, synthetic } = await demo();
  assert.equal(requests.length, synthetic.length);
  assert.deepEqual(JSON.parse(String(requests[0]!.messages[0]!.content)), synthetic[0]!.tuple);
  assert.doesNotMatch(JSON.stringify(requests[0]!.output_config), /answer|expected/);
});

test("只看負評永遠找不到沒人回報的問題，加上隨機才有機會", async () => {
  const { feedbackOnly, mixed } = await demo();
  assert.equal(feedbackOnly, 0);
  assert.ok(mixed > 200 && mixed < 700, `實際 ${mixed}`);
  assert.equal(problemsIn(LOGS).length, 2);
});

test("同一個種子抽到同一批，而且不重複；新題目用程式就能檢查", () => {
  const pick = () => sampleRandom(LOGS, 10, seeded(7)).map((l) => l.id);
  assert.deepEqual(pick(), pick());
  assert.equal(new Set(pick()).size, 10);
  assert.deepEqual([sameLanguage("Where is it?", "明天送達。"), sameLanguage("Where is it?", "Tomorrow."), sameLanguage("到了嗎？", "明天送達。")], [false, true, true]);
});
