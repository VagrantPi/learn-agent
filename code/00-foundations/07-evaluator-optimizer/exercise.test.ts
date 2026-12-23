import assert from "node:assert/strict";
import test from "node:test";

const { decide, calibrate }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

test("1. 通過優先，即使剛好在最後一輪", () => {
  assert.equal(decide([0], 3), "pass");
  assert.equal(decide([3, 1, 0], 3), "pass");
});

test("2. 用完輪數就停", () => {
  assert.equal(decide([3, 2, 1], 3), "limit");
});

test("3. 連續兩輪沒有超越先前最佳，就提早停", () => {
  assert.equal(decide([2, 2, 2], 9), "stalled");
  assert.equal(decide([4, 1, 3, 2], 9), "stalled");
});

test("4. 還在進步，或輪數太少，就繼續", () => {
  assert.equal(decide([5], 9), "continue");
  assert.equal(decide([2, 3], 9), "continue");
  assert.equal(decide([4, 3, 4], 9), "continue");
  assert.equal(decide([3, 4, 2], 9), "continue");
});

test("5. 分開計算兩種錯誤", () => {
  const labels = [
    { human: true, evaluator: true },
    { human: false, evaluator: false },
    { human: false, evaluator: true },
    { human: true, evaluator: false },
    { human: false, evaluator: true },
  ];
  assert.deepEqual(calibrate(labels), { agreement: 0.4, falsePass: 2, falseFail: 1 });
  assert.throws(() => calibrate([]), (e: Error) => e.message !== "TODO");
});
