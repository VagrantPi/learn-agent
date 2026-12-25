import assert from "node:assert/strict";
import test from "node:test";
import { MODELS, NEEDS, nextStep, pickModel, TEAMS } from "./main.ts";

test("四個團隊都說要微調，只有一個真的適合", () => {
  assert.deepEqual(TEAMS.map(nextStep), ["檢索", "先改 prompt，加上範例", "留在 prompt，等規格穩定", "可以試微調"]);
});

test("缺的是事實時，好例子再多也不改變答案", () => {
  assert.equal(nextStep({ ...TEAMS[0]!, examples: 1_000_000 }), "檢索");
});

test("文件很短，連檢索都不用", () => {
  assert.equal(nextStep({ ...TEAMS[0]!, documentTokens: 3000 }), "把文件放進 prompt");
});

test("選最便宜的合格模型，不是分數最高的", () => {
  assert.deepEqual(pickModel(MODELS, NEEDS), { picked: "中型的", out: { 最強的: "資料不能送到那個地區", 小型的: "只過 81 題" } });
});

test("沒有合格的就回傳 null，不可以勉強選一個", () => {
  assert.equal(pickModel(MODELS, { passed: 99, p95Ms: 3000 }).picked, null);
});
