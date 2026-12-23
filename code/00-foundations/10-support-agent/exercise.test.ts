import assert from "node:assert/strict";
import test from "node:test";

const { passRates, regressions, percentile, costUsd }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const r = (task: string, passed: boolean) => ({ task, passed });

test("1. 每個任務分開計算通過率", () => {
  assert.deepEqual(passRates([r("甲", true), r("乙", false), r("甲", false), r("乙", false)]), { 甲: 0.5, 乙: 0 });
});

test("2. 平均沒變，也要抓出個別任務的退步", () => {
  assert.deepEqual(regressions({ 甲: 1, 乙: 0.5 }, { 甲: 0.5, 乙: 1 }), ["甲"]);
  assert.deepEqual(regressions({ 甲: 1, 乙: 0 }, { 甲: 1, 乙: 0 }), []);
});

test("3. 消失的任務算退步，即使原本是 0", () => {
  assert.deepEqual(regressions({ 甲: 1, 乙: 0 }, { 甲: 1 }), ["乙"]);
});

test("4. 百分位數：依數值排序，且不改動原陣列", () => {
  const ms = [900, 1000, 80, 100, 200];
  assert.equal(percentile(ms, 50), 200);
  assert.equal(percentile(ms, 95), 1000);
  assert.equal(percentile(ms, 20), 80);
  assert.deepEqual(ms, [900, 1000, 80, 100, 200]);
  assert.throws(() => percentile([], 50), (e: Error) => e.message !== "TODO");
});

test("5. 費用包含快取寫入與讀取", () => {
  const price = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 };
  const usage = { input_tokens: 100_000, output_tokens: 10_000, cache_creation_input_tokens: null, cache_read_input_tokens: null };
  assert.ok(Math.abs(costUsd([usage], price) - 0.6) < 1e-9);
  const cached = { ...usage, input_tokens: 0, cache_creation_input_tokens: 100_000, cache_read_input_tokens: 1_000_000 };
  assert.ok(Math.abs(costUsd([usage, cached], price) - 1.5) < 1e-9);
});
