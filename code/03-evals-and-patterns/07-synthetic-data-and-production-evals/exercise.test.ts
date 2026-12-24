import assert from "node:assert/strict";
import test from "node:test";
import type { Eval, Log, Quota } from "./exercise.ts";

const { pickBatch, planEvals }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const log = (id: string, change: Partial<Log> = {}): Log => ({ id, turns: 1, feedback: null, flagged: false, ...change });
const quota = (change: Partial<Quota> = {}): Quota => ({ random: 1, feedback: 0, flagged: 0, longest: 0, ...change });
/** 依序回傳指定的數字。用完就報錯，才看得出多呼叫了幾次。 */
const dice = (...values: number[]) => () => { if (values.length === 0) throw new Error("random 呼叫太多次"); return values.shift()!; };
const freeze = <T>(value: T): T => { if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const throws = (fn: () => unknown, name: string) => assert.throws(fn, (e: Error) => e.message !== "TODO" && !e.message.includes("太多次"), `沒有擋下：${name}`);

const LOGS = freeze([
  log("a", { feedback: "up", turns: 9 }),
  log("b", { feedback: "down", flagged: true }),
  log("c", { flagged: true, turns: 5 }),
  log("d", { feedback: "down", turns: 9 }),
  log("e"),
  log("f", { flagged: true }),
]);
const show = (picks: { id: string; reason: string }[]) => picks.map((p) => `${p.id}:${p.reason}`).join(" ");

test("1. 先隨機，再依訊號選，同一筆不會選兩次", () => {
  const all = quota({ random: 1, feedback: 1, flagged: 1, longest: 1 });
  assert.equal(show(pickBatch(LOGS, new Set(), all, dice(0.99))), "f:random b:feedback c:flagged a:longest", "a 和 d 輪數相同，依原本的順序");
  assert.equal(show(pickBatch(LOGS, new Set(), all, dice(0.2))), "b:random d:feedback c:flagged a:longest", "b 已經被隨機選走，後面要換下一筆");
  assert.equal(show(pickBatch(LOGS, new Set(), quota({ feedback: 1, longest: 2 }), dice(0.7))), "e:random b:feedback a:longest d:longest");
});

test("2. 隨機的結果可以重現", () => {
  assert.equal(show(pickBatch(LOGS, new Set(), quota({ random: 3 }), dice(0.5, 0.5, 0.5))), "d:random c:random e:random", "每選一筆，候選就少一筆，並維持原本的順序");
  assert.equal(show(pickBatch(LOGS, new Set(["a", "d", "f"]), quota({ random: 2 }), dice(0, 0.99))), "b:random e:random", "只從還沒讀過的裡面選");
});

test("3. 訊號不夠時，名額改成隨機", () => {
  const plain = [log("a"), log("b", { feedback: "down" }), log("c"), log("d")];
  assert.equal(show(pickBatch(plain, new Set(), quota({ feedback: 2, flagged: 1 }), dice(0, 0, 0))), "a:random b:feedback c:random d:random");
  const upvoted = [log("a", { feedback: "up" }), log("b", { feedback: "up" })];
  assert.equal(show(pickBatch(upvoted, new Set(), quota({ feedback: 1 }), dice(0, 0))), "a:random b:random", "正面回饋不是問題訊號");
});

test("4. 讀過的不再選，不夠就有多少選多少", () => {
  const big = quota({ random: 5, feedback: 5, flagged: 5, longest: 5 });
  const picks = pickBatch(LOGS, new Set(["b", "c"]), big, dice(0, 0, 0, 0));
  assert.equal(show(picks), "a:random d:random e:random f:random");
  assert.deepEqual(pickBatch(LOGS, new Set(LOGS.map((l) => l.id)), big, dice()), []);
  assert.deepEqual(pickBatch([], new Set(), big, dice()), []);
  assert.equal(show(pickBatch(LOGS, new Set(["b", "a"]), quota({ feedback: 1, longest: 1 }), dice(0.5))), "e:random d:feedback c:longest", "每一種方式都要略過讀過的");
});

const judge = (change: Partial<Eval> = {}): Eval => ({ name: "x", kind: "judge", impact: "medium", triggered: true, history: [], ...change });
const FULL = { passed: 10, total: 10 };
const SOME = { passed: 9, total: 10 };
const plan = (change: Partial<Eval>, runs = 2) => { const [p] = planEvals([judge(change)], runs); return `${p!.schedule}${p!.makeHarder ? "＋加難" : ""}`; };

test("5. 頻率看成本、飽和與代價", () => {
  assert.equal(plan({ kind: "assertion", history: [FULL, FULL] }), "every_change", "便宜的檢查，飽和了也不要停");
  assert.equal(plan({ kind: "assertion", impact: "low", triggered: false }), "every_change");
  assert.equal(plan({ impact: "high", history: [FULL, FULL] }), "every_release＋加難", "代價高的，飽和了也不能淘汰");
  assert.equal(plan({ history: [FULL, FULL] }), "rare_or_retire＋加難");
  assert.equal(plan({ history: [FULL, SOME] }), "nightly");
  assert.equal(plan({ impact: "high", history: [{ passed: 0, total: 10 }] }), "nightly");
  assert.equal(plan({ impact: "low", history: [SOME] }), "rare_or_retire");
  assert.equal(plan({ impact: "low", history: [FULL, FULL] }), "rare_or_retire＋加難");
  assert.equal(plan({ impact: "high", triggered: false, history: [FULL, FULL] }), "prove_first", "從來沒觸發過，全部通過沒有意義");
  assert.equal(plan({ impact: "low", triggered: false }), "prove_first");
  const two = planEvals([judge({ name: "乙" }), judge({ name: "甲", kind: "assertion" })], 1);
  assert.deepEqual(two, [{ name: "乙", schedule: "nightly", makeHarder: false }, { name: "甲", schedule: "every_change", makeHarder: false }]);
});

test("6. 飽和只看最近幾輪，資料不合理就報錯", () => {
  assert.equal(plan({ history: [SOME, FULL, FULL] }), "rare_or_retire＋加難", "更早的失敗不影響");
  assert.equal(plan({ history: [FULL, FULL, SOME] }), "nightly", "最新的一輪在最後面");
  assert.equal(plan({ history: [FULL] }), "nightly", "輪數不足，還不能說飽和");
  assert.equal(plan({ history: [FULL, { passed: 0, total: 0 }] }), "nightly", "一題都沒跑，不是全部通過");
  for (const runs of [0, 1.5, NaN]) throws(() => planEvals([judge()], runs), `runs = ${runs}`);
  throws(() => planEvals([judge(), judge()], 1), "名稱重複");
  for (const bad of [{ passed: 2, total: 1 }, { passed: -1, total: 1 }, { passed: 0.5, total: 1 }, { passed: 0, total: NaN }]) throws(() => planEvals([judge({ history: [bad, FULL] })], 1), JSON.stringify(bad));
  for (const bad of [{ random: 0 }, { random: 1.5 }, { feedback: -1 }, { flagged: 0.5 }, { longest: NaN }]) throws(() => pickBatch(LOGS, new Set(), quota(bad), dice(0, 0, 0)), JSON.stringify(bad));
  throws(() => pickBatch([log("a"), log("a")], new Set(), quota(), dice(0)), "紀錄重複");
});
