import assert from "node:assert/strict";
import test from "node:test";
import type { Candidate, Comparison } from "./exercise.ts";

const { auditPosition, biasWarnings, comparePair }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const A: Candidate = Object.freeze({ id: "A", model: "m-a", text: "甲的回答" });
const B: Candidate = Object.freeze({ id: "B", model: "m-b", text: "乙的回答" });
/** 依劇本回答，並記下每次收到的參數。 */
const judge = (...script: unknown[]) => {
  const calls: unknown[][] = [];
  const run = async (...args: unknown[]) => {
    calls.push(args);
    const next = script[calls.length - 1];
    if (next instanceof Error) throw next;
    return next;
  };
  return { run, calls };
};
const throws = (fn: () => unknown, name: string) => assert.throws(fn, (e: Error) => e.message !== "TODO", `沒有擋下：${name}`);

test("1. 兩次都選同一個候選才算贏", async () => {
  const a = judge("first", "second");
  assert.deepEqual(await comparePair(a.run, A, B), { result: "win", winnerId: "A", needsHuman: false, picks: ["first", "second"] });
  assert.deepEqual(a.calls, [[A.text, B.text], [B.text, A.text]], "第二次要交換順序，而且只給文字");
  assert.equal((await comparePair(judge("second", "first").run, A, B)).winnerId, "B", "第二次的 first 是 B");
});

test("2. 不一致就不能選出勝方", async () => {
  const human = { result: "tie_or_inconsistent", winnerId: null, needsHuman: true };
  for (const [one, two] of [["first", "first"], ["second", "second"], ["first", "tie"], ["tie", "second"]] as const) {
    assert.deepEqual(await comparePair(judge(one, two).run, A, B), { ...human, picks: [one, two] }, `${one}、${two} 應該是不一致`);
  }
  assert.deepEqual(await comparePair(judge("tie", "tie").run, A, B), { ...human, needsHuman: false, picks: ["tie", "tie"] }, "兩次都平手是一致的結論");
});

test("3. 壞掉的評分是 error，不是平手", async () => {
  const error = { result: "error", winnerId: null, needsHuman: true };
  for (const bad of [new Error("逾時"), "First", "A", "", null, undefined, 1, { winner: "first" }, ["first"]]) {
    const early = judge(bad, "first");
    assert.deepEqual(await comparePair(early.run, A, B), { ...error, picks: [] }, `第一次壞掉應該是 error：${String(bad)}`);
    assert.equal(early.calls.length, 1, "第一次就壞了，不用再問第二次");
    assert.deepEqual(await comparePair(judge("first", bad).run, A, B), { ...error, picks: ["first"] }, `第二次壞掉應該是 error：${String(bad)}`);
  }
  const unused = judge("first", "second");
  await assert.rejects(comparePair(unused.run, A, { ...B, id: "A" }), (e: Error) => e.message !== "TODO", "沒有擋下：id 相同");
  assert.equal(unused.calls.length, 0);
});

const FAMILIES = { "m-a": "甲家", "m-a2": "甲家", "m-b": "乙家", "m-c": "丙家" };
const warn = (change: Partial<Parameters<typeof biasWarnings>[0]> = {}, ratio = 2) => biasWarnings({ a: A, b: B, winnerId: "A", judgeModel: "m-c", ...change }, FAMILIES, ratio);

test("4. 長度警示：只在長的那則贏時", () => {
  const long = { ...A, text: "字".repeat(9) }, short = { ...B, text: "字".repeat(4) };
  assert.deepEqual(warn({ a: long, b: short }), ["longer_won"]);
  assert.deepEqual(warn({ a: long, b: short, winnerId: "B" }), [], "短的贏了，不是冗長偏差");
  assert.deepEqual(warn({ a: long, b: short, winnerId: null }), [], "沒有勝方");
  assert.deepEqual(warn({ a: { ...A, text: "短" }, b: { ...B, text: "字".repeat(9) }, winnerId: null }), [], "沒有勝方，就沒有冗長偏差可言");
  assert.deepEqual(warn({ a: short, b: long, winnerId: "A" }), ["longer_won"], "用 id 找勝方，不是看它放在 a 還是 b");
  assert.deepEqual(warn({ a: { ...A, text: "字".repeat(3) }, b: { ...B, text: "字".repeat(9) }, winnerId: "B" }), ["longer_won"], "B 贏也要檢查");
  assert.deepEqual(warn({ a: { ...A, text: "字".repeat(8) }, b: short }), [], "剛好等於不算");
  assert.deepEqual(warn({ a: { ...A, text: "👍".repeat(6) }, b: short }), [], "一個 emoji 是一個字");
  assert.deepEqual(warn({ b: { ...B, text: "" } }), ["longer_won"], "對方是空的");
  for (const bad of [0.5, 0, NaN, Infinity]) throws(() => warn({}, bad), `maxRatio = ${bad}`);
  throws(() => warn({ winnerId: "C" }), "勝方不是候選");
});

test("5. 家族警示：同家族，或不知道是哪一家", () => {
  assert.deepEqual(warn({ judgeModel: "m-a" }), ["same_family"]);
  assert.deepEqual(warn({ judgeModel: "m-a2" }), ["same_family"], "名稱不同，家族相同");
  assert.deepEqual(warn({ judgeModel: "m-b", winnerId: null }), ["same_family"], "沒有勝方也要警示，第二個候選也要看");
  assert.deepEqual(warn({ judgeModel: "新模型" }), ["unknown_family"]);
  assert.deepEqual(warn({ judgeModel: "新模型", a: { ...A, model: "也不認識" } }), ["unknown_family"], "兩個都不認識，不代表同一家");
  assert.deepEqual(warn({ judgeModel: "m-a", b: { ...B, model: "不認識", text: "" } }), ["longer_won", "same_family", "unknown_family"]);
  assert.deepEqual(warn({ judgeModel: "constructor" }), ["unknown_family"], "物件內建的名稱不是模型");
});

test("6. 整批統計：偏好哪一個位置都算", () => {
  const row = (result: Comparison["result"], needsHuman: boolean, ...picks: Comparison["picks"]): Comparison => ({ result, winnerId: result === "win" ? "A" : null, needsHuman, picks });
  const rows = [row("win", false, "first", "second"), row("tie_or_inconsistent", true, "first", "first"), row("tie_or_inconsistent", true, "first", "tie"), row("tie_or_inconsistent", false, "tie", "tie"), row("error", true, "first")];
  assert.deepEqual(auditPosition(rows, 2), { first: 4, second: 1, inconsistent: 2, errors: 1, suspectPosition: true }, "出錯的題目不列入 first");
  assert.equal(auditPosition(rows, 3).suspectPosition, false, "差距剛好等於 maxGap 不算");
  assert.equal(auditPosition([row("tie_or_inconsistent", true, "second", "second")], 1).suspectPosition, true, "偏好第二則也是偏差");
  assert.deepEqual(auditPosition([], 0), { first: 0, second: 0, inconsistent: 0, errors: 0, suspectPosition: false });
  for (const bad of [-1, 0.5, NaN]) throws(() => auditPosition([], bad), `maxGap = ${bad}`);
});
