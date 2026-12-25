import assert from "node:assert/strict";
import test from "node:test";
import type { Hosted, SelfHosted, Workload } from "./exercise.ts";

const { assess }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const LOAD: Workload = { maxInputTokens: 3500, maxOutputTokens: 596, concurrency: 3, restrictedData: false };
const API: Hosted = { kind: "hosted", contextLimit: 100_000, concurrencyLimit: 50, approvedForRestrictedData: false };
/** 每個請求 4096 token × 512 KB = 2048 MB。24000 - 14000 - 1000 = 9000，放得下 4 個。 */
const OWN: SelfHosted = {
  kind: "self-hosted", contextLimit: 4096, gpus: 1, gpuMemoryMB: 24_000, weightsMB: 14_000, reserveMB: 1000, kvKBPerToken: 512,
  quantized: false, evalRerun: false, licenseAllowsUse: true, busyPercent: 60, hasOnCall: true,
};
const own = (change: Partial<SelfHosted> = {}, load: Partial<Workload> = {}) => assess({ ...LOAD, ...load }, { ...OWN, ...change });
const api = (change: Partial<Hosted> = {}, load: Partial<Workload> = {}) => assess({ ...LOAD, ...load }, { ...API, ...change });
const rejects = (action: () => unknown, message: string) => assert.throws(action, { name: "Error", message: /^(?!TODO)/ }, message);

test("1. 自架：估算每個請求的記憶體與容量", () => {
  assert.deepEqual(own(), { ready: true, kvMBPerRequest: 2048, capacity: 4, blockers: [], warnings: [] });
});

test("2. 取整要保守：記憶體進位，數量捨去", () => {
  assert.equal(own({}, { maxInputTokens: 3501 - 596 }).kvMBPerRequest, 1751, "3501 × 512 ÷ 1024 = 1750.5，要算 1751");
  assert.equal(own({ gpuMemoryMB: 15_000 + 2048 * 3 }).capacity, 3, "剛好放得下 3 個");
  assert.equal(own({ gpuMemoryMB: 15_000 + 2048 * 3 - 1 }).capacity, 2, "差 1 MB，就只能放 2 個");
});

test("3. 多張 GPU 分開計算，零頭不能合併", () => {
  assert.equal(own({ gpus: 3, gpuMemoryMB: 15_000 + 3000 }).capacity, 3, "每張剩 3000 MB，各放 1 個，不是合起來放 4 個");
});

test("4. 放不下和不夠用是兩件事", () => {
  assert.deepEqual(own({ weightsMB: 30_000 }), { ready: false, kvMBPerRequest: 2048, capacity: 0, blockers: ["model-does-not-fit"], warnings: [] }, "加再多張同樣的 GPU 也沒用");
  assert.deepEqual(own({ gpuMemoryMB: 15_000, gpus: 9 }).blockers, ["model-does-not-fit"], "模型放得下，但沒有空間給請求");
  assert.deepEqual(own({}, { concurrency: 5 }).blockers, ["not-enough-capacity"]);
  assert.deepEqual(own({}, { concurrency: 5 }).warnings, [], "已經不夠了，不用再說快滿了");
});

test("5. 輸入加輸出一起算長度", () => {
  assert.deepEqual(own({}, { maxOutputTokens: 597 }).blockers, ["context-exceeded"], "3500 + 597 = 4097，比上限多 1");
  assert.deepEqual(api({ contextLimit: 4095 }).blockers, ["context-exceeded"], "託管 API 一樣有上限");
  assert.deepEqual(api({ contextLimit: 4096 }).blockers, []);
});

test("6. 託管 API：看供應商的限制與資料規定", () => {
  assert.deepEqual(api(), { ready: true, kvMBPerRequest: null, capacity: 50, blockers: [], warnings: [] }, "供應商的記憶體我們不知道");
  assert.deepEqual(api({}, { restrictedData: true }).blockers, ["data-not-allowed"]);
  assert.deepEqual(api({ approvedForRestrictedData: true }, { restrictedData: true }).blockers, []);
  assert.deepEqual(own({}, { restrictedData: true }).blockers, [], "自架時資料沒有離開");
  assert.deepEqual(api({ concurrencyLimit: 2 }).blockers, ["not-enough-capacity"]);
});

test("7. 超過八成才算快滿", () => {
  assert.deepEqual(api({ concurrencyLimit: 10 }, { concurrency: 8 }).warnings, [], "剛好八成還可以");
  assert.deepEqual(api({ concurrencyLimit: 10 }, { concurrency: 9 }).warnings, ["nearly-full"]);
  assert.deepEqual(api({ concurrencyLimit: 10 }, { concurrency: 10 }), { ready: true, kvMBPerRequest: null, capacity: 10, blockers: [], warnings: ["nearly-full"] }, "剛好用滿，放得下");
});

test("8. 警告不會阻止上線", () => {
  const risky = own({ quantized: true, busyPercent: 29, hasOnCall: false }, { concurrency: 4 });
  assert.deepEqual(risky, { ready: true, kvMBPerRequest: 2048, capacity: 4, blockers: [], warnings: ["eval-not-rerun", "nearly-full", "mostly-idle", "no-on-call"] });
  assert.deepEqual(own({ quantized: true, evalRerun: true, busyPercent: 30 }).warnings, []);
});

test("9. 問題全部列出，順序固定", () => {
  const bad = own({ licenseAllowsUse: false, contextLimit: 4000, quantized: true }, { concurrency: 99 });
  assert.deepEqual([bad.ready, bad.blockers, bad.warnings], [false, ["context-exceeded", "license-not-allowed", "not-enough-capacity"], ["eval-not-rerun"]]);
  assert.deepEqual(own({ licenseAllowsUse: false, weightsMB: 30_000 }).blockers, ["license-not-allowed", "model-does-not-fit"]);
  assert.deepEqual(api({ contextLimit: 1, concurrencyLimit: 1 }, { restrictedData: true }).blockers, ["context-exceeded", "data-not-allowed", "not-enough-capacity"]);
});

test("10. 拒絕不合理的數字，也不修改輸入", () => {
  for (const bad of [0, -1, 1.5, NaN, Infinity]) {
    for (const key of ["maxInputTokens", "maxOutputTokens", "concurrency"] as const) rejects(() => own({}, { [key]: bad }), `${key}：${bad}`);
    for (const key of ["contextLimit", "gpus", "gpuMemoryMB", "weightsMB", "kvKBPerToken"] as const) rejects(() => own({ [key]: bad }), `${key}：${bad}`);
    for (const key of ["contextLimit", "concurrencyLimit"] as const) rejects(() => api({ [key]: bad }), `${key}：${bad}`);
    if (bad !== 0) for (const key of ["reserveMB", "busyPercent"] as const) rejects(() => own({ [key]: bad }), `${key}：${bad}`);
  }
  rejects(() => own({ busyPercent: 101 }), "忙碌比例不會超過 100");
  assert.deepEqual(own({ reserveMB: 0, busyPercent: 0 }).warnings, ["mostly-idle"]);
  assert.equal(own({ busyPercent: 100 }).ready, true);
  assert.doesNotThrow(() => assess(Object.freeze({ ...LOAD }), Object.freeze({ ...OWN })));
});
