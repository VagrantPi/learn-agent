import assert from "node:assert/strict";
import test from "node:test";
import { JOBS, latency, seats, serve } from "./main.ts";

test("前綴快取只縮短第一個字之前的時間", () => {
  const cold = latency({ input: 4000, cached: 0, output: 200 });
  const warm = latency({ input: 4000, cached: 3500, output: 200 });
  assert.deepEqual([cold, warm], [{ ttft: 400, total: 5375 }, { ttft: 50, total: 5025 }]);
  assert.equal(cold.total - cold.ttft, warm.total - warm.ttft, "寫輸出的時間完全一樣");
});

test("整批進出：短的做完了，位子還是空著", () => {
  assert.deepEqual(serve(JOBS, 3, false), { finishedAt: { A: 2, C: 3, B: 8, D: 10, F: 10, E: 11 }, steps: 11, busyPercent: 61 });
});

test("隨到隨補：同樣的工作，提早做完", () => {
  assert.deepEqual(serve(JOBS, 3, true), { finishedAt: { A: 2, C: 3, D: 4, E: 6, F: 6, B: 8 }, steps: 8, busyPercent: 83 });
});

test("長度都一樣時，兩種批次沒有差別", () => {
  const same = JOBS.map((job) => ({ ...job, tokens: 4 }));
  assert.deepEqual(serve(same, 3, true), serve(same, 3, false));
});

test("權重變小，空出來的記憶體可以多服務幾個人", () => {
  assert.equal(seats({ gpu: 24, weights: 14, reserve: 2, perRequest: 2 }), 4);
  assert.equal(seats({ gpu: 24, weights: 7, reserve: 2, perRequest: 2 }), 7);
  assert.equal(seats({ gpu: 12, weights: 14, reserve: 2, perRequest: 2 }), 0, "放不下模型，不可以是負的");
});
