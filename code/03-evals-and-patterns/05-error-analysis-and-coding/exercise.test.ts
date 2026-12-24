import assert from "node:assert/strict";
import test from "node:test";
import type { Mode, Review } from "./exercise.ts";

const { checkCoverage, isSaturated, summarize }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const MODES: Mode[] = [{ name: "語氣", severity: 1 }, { name: "日期", severity: 2 }, { name: "轉真人", severity: 3 }, { name: "捏造", severity: 3 }];
const fail = (traceId: string, ...modes: string[]): Review => ({ traceId, verdict: "fail", modes });
const pass = (traceId: string): Review => ({ traceId, verdict: "pass", modes: [] });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const freeze = <T>(value: T): T => { if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const throws = (fn: () => unknown, pattern: RegExp, name: string) => assert.throws(fn, (e: Error) => pattern.test(e.message) && e.message !== "TODO", `沒有擋下：${name}`);

test("1. 找出沒審查、沒標籤、矛盾與未知的標籤", () => {
  const reviews = [fail("t4", "日期", "運費", "運費"), fail("t2"), { ...pass("t1"), modes: ["語氣", "包裝"] }];
  assert.deepEqual(checkCoverage(freeze(ids(5)), freeze(MODES), freeze(reviews)), {
    unreviewed: ["t3", "t5"],
    unlabeled: ["t2"],
    contradictory: ["t1"],
    unknown: [{ traceId: "t4", mode: "運費" }, { traceId: "t1", mode: "包裝" }],
  });
  assert.deepEqual(checkCoverage(ids(2), MODES, [pass("t2"), fail("t1", "日期")]), { unreviewed: [], unlabeled: [], contradictory: [], unknown: [] });
});

test("2. 清單本身有問題就報錯", () => {
  throws(() => checkCoverage([], MODES, []), /./, "空的清單");
  throws(() => checkCoverage(["t1", "t1"], MODES, [pass("t1")]), /./, "重複的 trace");
  throws(() => checkCoverage(["t1"], [...MODES, { name: "日期", severity: 1 }], [pass("t1")]), /./, "重複的分類");
  throws(() => checkCoverage(ids(2), MODES, [pass("t1"), fail("t1", "日期")]), /t1/, "審查了兩次");
  throws(() => checkCoverage(ids(2), MODES, [pass("t1"), pass("t9")]), /t9/, "不在清單裡");
});

test("3. 一筆多種失敗：分開計數，兩種比例不混用", () => {
  const reviews = [fail("t1", "日期", "語氣"), fail("t2", "日期", "日期"), pass("t3"), fail("t4", "語氣"), fail("t5", "日期"), pass("t6"), pass("t7"), pass("t8")];
  const { traces, failed, rows } = summarize(freeze(ids(8)), freeze(MODES), freeze(reviews));
  assert.deepEqual([traces, failed], [8, 4], "失敗是算 trace，不是算標籤");
  assert.deepEqual(rows[0], { mode: "日期", count: 3, shareOfFailed: 0.75, shareOfAll: 0.375, priority: 6 });
  assert.deepEqual(rows[1], { mode: "語氣", count: 2, shareOfFailed: 0.5, shareOfAll: 0.25, priority: 2 });
});

test("4. 排序看嚴重度，同分維持原本的順序，沒發生的也列出", () => {
  const order = (reviews: Review[], modes = MODES) => summarize(reviews.map((r) => r.traceId), modes, reviews).rows.map((r) => `${r.mode}${r.priority}`);
  assert.deepEqual(order([fail("t1", "語氣"), fail("t2", "語氣"), fail("t3", "轉真人")]), ["轉真人3", "語氣2", "日期0", "捏造0"], "一筆嚴重的，排在兩筆輕微的前面");
  assert.deepEqual(order([fail("t1", "捏造"), fail("t2", "轉真人")]), ["轉真人3", "捏造3", "語氣0", "日期0"]);
  assert.deepEqual(order([fail("t1", "捏造"), fail("t2", "轉真人")], [...MODES].reverse()), ["捏造3", "轉真人3", "日期0", "語氣0"], "同分時照 modes 的順序，不是照名稱");
  assert.deepEqual(order([fail("t1", "語氣"), fail("t2", "語氣"), fail("t3", "日期")], [...MODES].reverse()), ["日期2", "語氣2", "捏造0", "轉真人0"], "priority 相同就算同分，不要再比件數");
  const clean = summarize(["t1"], MODES, [pass("t1")]);
  assert.deepEqual([clean.failed, clean.rows[0]], [0, { mode: "語氣", count: 0, shareOfFailed: 0, shareOfAll: 0, priority: 0 }], "沒有失敗時，不可以出現 NaN");
});

test("5. 沒審查完就不給數字", () => {
  throws(() => summarize(ids(2), MODES, [pass("t1")]), /./, "有一筆沒審查，不可以當成通過");
  throws(() => summarize(["t1"], MODES, [fail("t1")]), /./, "失敗但沒標籤");
  throws(() => summarize(["t1"], MODES, [{ ...pass("t1"), modes: ["日期"] }]), /./, "通過卻有標籤");
  throws(() => summarize(["t1"], MODES, [fail("t1", "日期", "運費")]), /./, "未知的標籤，不可以默默丟掉");
});

test("6. 最近都沒有新的失敗種類，才算讀夠了", () => {
  const reviews = freeze([fail("t1", "日期"), fail("t2", "語氣"), pass("t3"), fail("t4", "日期")]);
  assert.equal(isSaturated(reviews, 2), true);
  assert.equal(isSaturated(reviews, 3), false, "第 2 筆出現了新的種類");
  assert.equal(isSaturated(reviews, 4), false, "沒有更早的資料可以比較");
  assert.equal(isSaturated([pass("t1"), pass("t2")], 2), false, "沒有更早的資料可以比較");
  assert.equal(isSaturated([fail("t1", "日期"), pass("t2"), fail("t3", "捏造"), fail("t4", "捏造")], 2), false, "在這幾筆之中第一次出現，也是新的");
  assert.equal(isSaturated([fail("t1", "日期"), fail("t2", "日期", "捏造")], 1), false, "每個標籤都要看");
  for (const window of [0, 1.5, NaN]) throws(() => isSaturated(reviews, window), /./, `window = ${window}`);
});
