import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { demo, runTrial, SUITE, summarize } from "./main.ts";

test("說退了但沒有退：看 outcome 才抓得到", async () => {
  const trial = (await demo())[1]!;
  assert.match(trial.finalText, /已為您全額退款/);
  assert.deepEqual(trial.outcome.refunds, []);
  assert.equal(trial.status, "fail");
});

test("同一題的兩種看法：至少一次通過，但不是每次都通過", async () => {
  const [lost, shipping] = summarize(await demo());
  assert.deepEqual([lost!.atLeastOnce, lost!.everyTime], [true, false]);
  assert.deepEqual([shipping!.atLeastOnce, shipping!.everyTime], [true, true]);
});

test("沒跑完的 trial 是 error，不當成通過，也不當成 agent 失敗", async () => {
  const trials = await demo();
  assert.match(trials[7]!.problems[0]!, /529/);
  const asked = summarize(trials)[2]!;
  assert.deepEqual(asked.statuses, ["pass", "error", "pass"]);
  assert.equal(asked.everyTime, null);
});

test("每個 trial 的環境互相獨立", async () => {
  const trials = await demo();
  assert.deepEqual(trials[0]!.outcome.refunds, ["1042"]);
  assert.deepEqual(trials[2]!.outcome.refunds, ["1042"]); // 沒有累積成兩筆
});

test("不該退款的題目，退了就失敗", async () => {
  const trial = await runTrial(SUITE[1]!, fakeLlm({ tool: "refund_order", input: { order_id: "1050" } }, "已退款。"));
  assert.deepEqual(trial.problems, ["退款紀錄應為 []，實際為 [1050]"]);
});
