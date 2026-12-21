import assert from "node:assert/strict";
import test from "node:test";
import type { Classify } from "./exercise.ts";

const { evaluate, rulesFirst }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const cases = [
  { message: "我要退款", expected: "refund" },
  { message: "App 閃退", expected: "technical" },
  { message: "幾點下班", expected: "general" },
  { message: "退款頁面打不開", expected: "technical" },
];
const naive: Classify = async (m) => (m.includes("退款") ? "refund" : m.includes("App") ? "technical" : "general");

test("1. 算出準確率", async () => {
  assert.equal((await evaluate(naive, cases)).accuracy, 0.75);
});

test("2. 列出答錯的案例，看得出錯在哪裡", async () => {
  assert.deepEqual((await evaluate(naive, cases)).mistakes, [
    { message: "退款頁面打不開", expected: "technical", actual: "refund" },
  ]);
});

test("3. 沒有案例時拋出錯誤", async () => {
  await assert.rejects(async () => evaluate(naive, []), (e: Error) => e.message !== "TODO");
});

const rules = [
  { pattern: /退款|退貨/, category: "refund" },
  { pattern: /退錢/, category: "refund" },
  { pattern: /閃退|打不開/, category: "technical" },
];

test("4. 規則命中就不呼叫模型，多條規則指向同一類也算", async () => {
  let calls = 0;
  const classify = rulesFirst(rules, async () => (calls++, "general"));
  assert.equal(await classify("我要退款"), "refund");
  assert.equal(await classify("退貨可以退錢嗎"), "refund");
  assert.equal(calls, 0);
});

test("5. 沒命中或互相衝突，才交給模型", async () => {
  const classify = rulesFirst(rules, async (m) => `模型判斷：${m}`);
  assert.equal(await classify("幾點下班"), "模型判斷：幾點下班");
  assert.equal(await classify("退款頁面打不開"), "模型判斷：退款頁面打不開");
});
