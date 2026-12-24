import assert from "node:assert/strict";
import test from "node:test";
import type { Config, Dimension, Grade, HardCheck, Trial } from "./exercise.ts";

const { grade, outcomeHas, usedTools }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const TRIAL: Trial = {
  id: "t1",
  outcome: { refunds: ["1042"], ticket: { status: "resolved", tags: ["lost"] }, note: "其他欄位" },
  toolCalls: [{ name: "get_shipment", input: { id: "1042" } }, { name: "get_order", input: { id: "1042" } }, { name: "refund_order", input: { id: "1042" } }],
  reply: "已退款",
};
const ok: HardCheck = { name: "可以", check: () => true };
const bad: HardCheck = { name: "不行", check: () => false };
const crash: HardCheck = { name: "壞掉", check: () => { throw new Error("檢查程式的 bug"); } };
const says = (name: string, value: unknown, weight = 1): Dimension => ({ name, weight, judge: async () => value });
const scores = (name: string, score: unknown, weight = 1, confidence: unknown = 0.9) => says(name, { score, confidence }, weight);

/** 評分一次，順便確認傳入的 trial 沒有被改。 */
async function run(change: Partial<Config>, trial = structuredClone(TRIAL)): Promise<Grade> {
  const before = structuredClone(trial);
  try {
    return await grade(trial, { checks: [ok], dimensions: [], minScore: 3, minConfidence: 0.6, sampled: new Set(), ...change });
  } finally {
    assert.deepEqual(trial, before, "不可以修改傳入的 trial");
  }
}
const short = ({ verdict, score, problems, needsHumanReview }: Grade) => ({ verdict, score, problems, needsHumanReview });

test("1. 看最終狀態，不規定步驟的順序", () => {
  const has = (expected: Record<string, unknown>) => outcomeHas("x", expected).check(structuredClone(TRIAL));
  assert.equal(has({ refunds: ["1042"] }), true, "其他欄位不用管");
  assert.equal(has({ ticket: { tags: ["lost"], status: "resolved" } }), true, "巢狀內容相等，欄位順序不同也可以");
  assert.equal(has({ ticket: { status: "resolved" } }), false, "巢狀的內容要完全相等");
  assert.equal(has({ refunds: ["1042", "1042"] }), false, "退了一次，不等於兩次");
  assert.equal(has({ refunds: ["1042"], note: "不同" }), false, "每個欄位都要符合");
  assert.equal(has({ missing: undefined }), false, "沒有這個欄位，不算符合");

  const used = (...names: string[]) => usedTools("x", names).check(structuredClone(TRIAL));
  assert.equal(used("get_order", "get_shipment"), true, "順序不同也可以，多用了其他工具也可以");
  assert.equal(used("get_order", "send_email"), false, "少用一個就不行");
  assert.deepEqual([outcomeHas("甲", {}).name, usedTools("乙", []).name], ["甲", "乙"]);
});

test("2. 硬性檢查沒過，再高的分數也救不回來", async () => {
  let called = 0;
  const perfect: Dimension = { name: "語氣", weight: 100, judge: async () => { called++; return { score: 5, confidence: 1 }; } };
  assert.deepEqual(short(await run({ checks: [bad, ok, crash], dimensions: [perfect] })), { verdict: "fail", score: null, problems: ["不行"], needsHumanReview: false });
  assert.deepEqual(short(await run({ checks: [crash, ok], dimensions: [perfect] })), { verdict: "error", score: null, problems: ["壞掉"], needsHumanReview: false });
  assert.equal(called, 0, "硬性檢查沒過，不要再花錢問模型");
  const sloppy = { name: "忘了回傳", check: (() => undefined) as unknown as HardCheck["check"] };
  const promise = { name: "回傳 Promise", check: (() => Promise.resolve(false)) as unknown as HardCheck["check"] };
  assert.deepEqual((await run({ checks: [sloppy, promise] })).problems, ["忘了回傳", "回傳 Promise"], "只有 true 才算通過");
});

test("3. 加權平均與門檻", async () => {
  const pass = await run({ dimensions: [scores("清楚", 4, 1), scores("語氣", 2, 3)], minScore: 2.5 });
  assert.deepEqual(short(pass), { verdict: "pass", score: 2.5, problems: [], needsHumanReview: false }, "剛好達到門檻就通過");
  const fail = await run({ dimensions: [scores("清楚", 4, 1), scores("語氣", 2, 3)], minScore: 2.6 });
  assert.deepEqual(short(fail), { verdict: "fail", score: 2.5, problems: [], needsHumanReview: false });
  assert.deepEqual(short(await run({})), { verdict: "pass", score: null, problems: [], needsHumanReview: false }, "沒有面向時，通過檢查就可以");
  assert.equal((await run({ checks: [], dimensions: [scores("清楚", 3)] })).verdict, "pass", "只有面向也可以");
});

test("4. 評分壞了是 error，不是 0 分，也不是通過", async () => {
  const broken: Record<string, unknown> = {
    "分數 0": { score: 0, confidence: 1 }, "分數 6": { score: 6, confidence: 1 }, "分數 3.5": { score: 3.5, confidence: 1 },
    "分數是字串": { score: "5", confidence: 1 }, "分數是 NaN": { score: NaN, confidence: 1 }, "沒有信心": { score: 5 },
    "信心 1.1": { score: 5, confidence: 1.1 }, "信心 -0.1": { score: 5, confidence: -0.1 }, "信心是 NaN": { score: 5, confidence: NaN },
    "unknown 但沒有信心": { score: "unknown" }, "null": null, "一段文字": "很好！",
  };
  for (const [name, value] of Object.entries(broken)) {
    const result = await run({ dimensions: [scores("清楚", 5), says("語氣", value)] });
    assert.deepEqual(short(result), { verdict: "error", score: null, problems: ["語氣"], needsHumanReview: false }, `沒有擋下：${name}`);
  }
  const crashed: Dimension = { name: "逾時", weight: 1, judge: async () => { throw new Error("timeout"); } };
  const mixed = await run({ dimensions: [crashed, scores("清楚", "unknown"), says("語氣", null)] });
  assert.deepEqual(short(mixed), { verdict: "error", score: null, problems: ["逾時", "語氣"], needsHumanReview: false }, "error 優先於 unknown，並列出每個壞掉的面向");
});

test("5. 不確定的交給真人", async () => {
  const unknown = await run({ dimensions: [scores("清楚", 5), scores("語氣", "unknown")] });
  assert.deepEqual(short(unknown), { verdict: "unknown", score: null, problems: ["語氣"], needsHumanReview: true });
  const review = async (change: Partial<Config>) => (await run(change)).needsHumanReview;
  assert.equal(await review({ dimensions: [scores("清楚", 5, 1, 0.59), scores("語氣", 5)] }), true, "任何一個信心不足就要看");
  assert.equal(await review({ dimensions: [scores("清楚", 1, 1, 0.59)] }), true, "沒通過但信心不足，也要看");
  assert.equal(await review({ dimensions: [scores("清楚", 5, 1, 0.6)] }), false, "信心剛好等於門檻，不用看");
  const sampled = new Set(["t1"]);
  for (const checks of [[ok], [bad], [crash]]) assert.equal(await review({ checks, sampled }), true, "抽樣到的，不管結果都要看");
  assert.equal(await review({ sampled: new Set(["t2"]) }), false, "抽樣的是別的 trial");
});

test("6. 拒絕沒有意義的設定，也不共用物件", async () => {
  const rejects = (change: Partial<Config>, name: string) => assert.rejects(run(change), Error, `沒有擋下：${name}`);
  await rejects({ checks: [], dimensions: [] }, "沒有任何檢查");
  for (const weight of [0, -1, 1.5, NaN]) await rejects({ dimensions: [scores("清楚", 5, weight)] }, `weight ${weight}`);
  for (const minScore of [0.9, 5.1, NaN]) await rejects({ minScore }, `minScore ${minScore}`);
  for (const minConfidence of [-0.1, 1.1, NaN]) await rejects({ minConfidence }, `minConfidence ${minConfidence}`);

  const vandal: HardCheck = { name: "會改資料的檢查", check: (t) => { t.outcome.refunds = []; t.toolCalls.length = 0; return true; } };
  const vandalJudge: Dimension = { name: "會改資料的評分", weight: 1, judge: async (t) => { (t.outcome.refunds as string[]).push("x"); return { score: 5, confidence: 1 }; } };
  let seen: unknown;
  const witness: Dimension = { name: "後面的評分", weight: 1, judge: async (t) => { seen = structuredClone(t); return { score: 5, confidence: 1 }; } };
  const input = structuredClone(TRIAL);
  const result = await run({ checks: [vandal, outcomeHas("退款正確", { refunds: ["1042"] })], dimensions: [vandalJudge, witness] }, input);
  assert.equal(result.verdict, "pass", "前面的檢查改了資料，不可以影響後面的檢查");
  assert.deepEqual(seen, TRIAL, "前面的評分改了資料，不可以影響後面的評分");
  assert.deepEqual(result.trial, TRIAL, "給真人看的複本要是原本的內容");
  (result.trial.outcome.refunds as string[]).push("y");
  assert.deepEqual(input, TRIAL, "改回傳的複本，不可以影響傳入的 trial");
});
