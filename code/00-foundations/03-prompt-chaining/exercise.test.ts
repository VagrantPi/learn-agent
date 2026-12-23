import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";

const { missingNumbers, translate }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

test("1. 找出遺漏的數字，依序且不重複", () => {
  assert.deepEqual(missingNumbers("延遲 3 天，補償 100 元，共 100 元", "late"), ["3", "100"]);
  assert.deepEqual(missingNumbers("補償 100 元", "a 100 TWD coupon"), []);
  assert.deepEqual(missingNumbers("沒有數字", "none"), []);
});

test("2. 比對完整的數字：100 不算有 10", () => {
  assert.deepEqual(missingNumbers("延遲 10 天", "a 100 TWD coupon"), ["10"]);
});

test("3. 第一次就通過，只呼叫一次", async () => {
  const llm = fakeLlm("3 days late");
  assert.equal(await translate(llm, "延遲 3 天"), "3 days late");
  assert.equal(llm.requests.length, 1);
});

test("4. 有遺漏時帶著原文與問題重試", async () => {
  const llm = fakeLlm("late", "3 days late");
  assert.equal(await translate(llm, "延遲 3 天"), "3 days late");
  const retry = String(llm.requests[1]!.messages[0]!.content);
  assert.ok(retry.includes("延遲 3 天"), "重試時要附上原文");
  assert.ok(retry.replace("延遲 3 天", "").includes("3"), "重試時要說明遺漏哪個數字");
});

test("5. 重試用完就拋出錯誤", async () => {
  const llm = fakeLlm("late", "late", "late");
  await assert.rejects(translate(llm, "延遲 3 天"));
  assert.equal(llm.requests.length, 2);
});
