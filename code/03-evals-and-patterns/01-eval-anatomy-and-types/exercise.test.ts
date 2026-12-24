import assert from "node:assert/strict";
import test from "node:test";
import type { RunSummary, Rules, Suites, Trial } from "./exercise.ts";

const { summarize, review }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const LETTER = { p: "pass", f: "fail", e: "error" } as const;
/** trials("a", "ppf") 是 a 題的三個 trial：通過、通過、失敗。 */
const trials = (taskId: string, letters: string): Trial[] => [...letters].map((c) => ({ taskId, status: LETTER[c as keyof typeof LETTER] }));

/** 執行後確認傳入的資料沒有被改，不管成功或失敗。 */
function unchanged<A extends unknown[], R>(run: (...args: A) => R, ...args: A): R {
  const before = structuredClone(args);
  try {
    return run(...args);
  } finally {
    assert.deepEqual(args, before, "不可以修改傳入的資料");
  }
}

test("1. 至少一次通過，和每次都通過，是兩件事", () => {
  const cases = { ppp: [true, true], pff: [true, false], fff: [false, false], ppe: [true, null], ffe: [null, false], pfe: [true, false], eee: [null, null] } as const;
  for (const [letters, expected] of Object.entries(cases)) {
    const [r] = unchanged(summarize, ["a"], trials("a", letters), 3).tasks;
    assert.deepEqual([r!.passAtK, r!.passHatK], expected, `${letters}：[至少一次, 每次都]`);
  }
});

test("2. 逐題計算，只看前 k 個 trial", () => {
  const log = [...trials("b", "pf"), ...trials("a", "epp"), ...trials("b", "f")];
  assert.deepEqual(unchanged(summarize, ["a", "b"], log, 2), {
    k: 2,
    tasks: [
      { id: "a", passed: 1, failed: 0, errors: 1, passAtK: true, passHatK: null },
      { id: "b", passed: 1, failed: 1, errors: 0, passAtK: true, passHatK: false },
    ],
  });
  assert.equal(summarize(["a"], trials("a", "pf"), 1).tasks[0]!.passHatK, true, "k 是 1 時，只看第一個 trial");
});

test("3. 資料不完整時要報錯，不能算出漂亮的數字", () => {
  const one = trials("a", "ppp");
  for (const k of [0, -1, 1.5, NaN]) assert.throws(() => summarize(["a"], one, k), Error, `沒有擋下 k = ${k}`);
  assert.throws(() => summarize([], [], 1), Error, "沒有擋下空的題組");
  assert.throws(() => summarize(["a", "a"], one, 1), Error, "沒有擋下重複的題目");
  assert.throws(() => summarize(["a", "b"], one, 3), /b/, "b 沒有任何 trial，訊息要寫出 b");
  assert.throws(() => summarize(["a"], one, 4), /a/, "trial 不足 k 個，訊息要寫出是哪一題");
  assert.throws(() => summarize(["a"], [...one, ...trials("zz", "p")], 1), /zz/, "不認識的題目，訊息要寫出 zz");
});

const run = (results: Record<string, string>): RunSummary => ({
  k: 4,
  tasks: Object.entries(results).map(([id, letters]) => {
    const count = (c: string) => [...letters].filter((x) => x === c).length;
    const [passed, failed, errors] = [count("p"), count("f"), count("e")];
    return { id, passed, failed, errors, passAtK: passed > 0 ? true : errors > 0 ? null : false, passHatK: failed > 0 ? false : errors > 0 ? null : true };
  }),
});
const rules: Rules = { runs: 2, minPassRate: 0.75 };
const check = (suites: Suites, history: RunSummary[], change: Partial<Rules> = {}) => unchanged(review, suites, history, { ...rules, ...change });

test("4. 畢業：最近幾輪都有完整的結果，而且達到門檻", () => {
  const suites = { capability: ["c", "a", "b"], regression: ["r"] };
  const graduated = (history: RunSummary[], change?: Partial<Rules>) => check({ capability: ["a"], regression: [] }, history, change).graduated;
  assert.deepEqual(graduated([run({ a: "pppf" }), run({ a: "pppf" })]), ["a"], "剛好達到門檻就可以畢業");
  assert.deepEqual(graduated([run({ a: "pppp" }), run({ a: "ppff" })]), ["a"], "看這幾輪的合計，6 / 8 剛好達到門檻");
  assert.deepEqual(graduated([run({ a: "pppf" }), run({ a: "ppff" })]), [], "5 / 8 沒有達到門檻");
  assert.deepEqual(graduated([run({ a: "ffff" }), run({ a: "pppp" }), run({ a: "pppp" })]), ["a"], "太舊的結果不算");
  assert.deepEqual(graduated([run({ a: "pppp" }), run({ a: "pppp" }), run({ a: "ffff" })]), [], "要看最近的，不是最早的");
  assert.deepEqual(graduated([run({ a: "pppp" })]), [], "只有一輪，還不能畢業");
  assert.deepEqual(graduated([]), [], "沒有歷史，不能畢業");
  assert.deepEqual(graduated([run({ a: "pppp" }), run({ a: "pppe" })]), [], "有 error 就還不確定");
  assert.deepEqual(graduated([run({ b: "pppp" }), run({ a: "pppp" })]), [], "有一輪沒有它的結果");

  const all = { a: "pppp", c: "pppp", b: "ffff", r: "pppp" };
  assert.deepEqual(check(suites, [run(all), run(all)]), {
    suites: { capability: ["b"], regression: ["r", "c", "a"] }, graduated: ["c", "a"], regressed: [], unverified: [],
  });
});

test("5. 退步與沒有驗證到，要分開說", () => {
  const suites = { capability: ["c"], regression: ["r1", "r2", "r3", "r4", "r5"] };
  const good = run({ r1: "pppp", r2: "pppp", r3: "pppp", r4: "pppp", r5: "pppp", c: "ffff" });
  const result = check(suites, [good, run({ r1: "pppp", r2: "pppf", r3: "pppe", r5: "ppfe", c: "ffff" })]);
  assert.deepEqual(result.regressed, ["r2", "r5"], "有 fail 就是退步，同時有 error 也一樣");
  assert.deepEqual(result.unverified, ["r3", "r4"], "有 error 或沒有結果，不能當成沒問題");
  assert.deepEqual(check(suites, [run({ r1: "ffff" }), good]).regressed, [], "只看最新一輪");
  assert.deepEqual(check(suites, []).unverified, suites.regression, "沒有歷史，全部都沒有驗證到");

  const fresh = check({ capability: ["c"], regression: [] }, [run({ c: "pppp" }), run({ c: "pppf" })]);
  assert.deepEqual([fresh.graduated, fresh.regressed], [["c"], []], "剛畢業的題目，這一輪不算退步");
});

test("6. 拒絕不合理的設定，也不共用陣列", () => {
  const suites = { capability: ["a"], regression: ["r"] };
  for (const runs of [0, -1, 1.5, NaN]) assert.throws(() => check(suites, [], { runs }), Error, `沒有擋下 runs = ${runs}`);
  for (const minPassRate of [0, -0.1, 1.01, NaN]) assert.throws(() => check(suites, [], { minPassRate }), Error, `沒有擋下 minPassRate = ${minPassRate}`);
  assert.doesNotThrow(() => check(suites, [], { minPassRate: 1 }), "minPassRate 可以是 1");
  assert.throws(() => check({ capability: ["a"], regression: ["a"] }, []), Error, "沒有擋下：同一題在兩組");
  assert.throws(() => check({ capability: ["a", "a"], regression: [] }, []), Error, "沒有擋下：同一組裡重複");
  const result = review(suites, [], rules);
  result.suites.capability.push("x");
  result.suites.regression.push("x");
  assert.deepEqual(suites, { capability: ["a"], regression: ["r"] }, "改回傳的分組，不可以影響傳入的");
});
