import assert from "node:assert/strict";
import test from "node:test";
import type { Limits, Need } from "./exercise.ts";

const { advise }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const LIMITS: Limits = { promptTokens: 20_000, minExamples: 50, minEvalCases: 30, maxSpecChanges: 1 };
type Change = Partial<Omit<Need, "knowledge">> & { knowledge?: Partial<Need["knowledge"]> };
/** 預設：窄任務，什麼都準備好了，可以微調。 */
const need = ({ knowledge, ...rest }: Change = {}): Need => ({
  gap: "behavior", promptTried: true, specChangesPerMonth: 0, examples: 600, evalCases: 100, mayTrainOnData: true, ...rest,
  knowledge: { tokens: 300_000, updatesPerMonth: 0, perUserAccess: false, ...knowledge },
});
const run = (change?: Change, limits: Partial<Limits> = {}) => advise(need(change), { ...LIMITS, ...limits });
const against = (change: Change, method = "fine-tuning") => run(change).rejected.find((r) => r.method === method)?.reasons;

test("1. 窄任務、條件齊全：prompt 之後可以微調", () => {
  assert.deepEqual(run(), { steps: ["prompt", "fine-tuning"], rejected: [{ method: "retrieval", reasons: ["no-missing-facts"] }], missing: [] });
  assert.deepEqual(against({ knowledge: { tokens: 5 } }, "retrieval"), ["no-missing-facts"], "不缺事實，就和文件長短無關");
});

test("2. 只缺事實：用檢索，好例子再多也不微調", () => {
  assert.deepEqual(run({ gap: "facts" }), { steps: ["prompt", "retrieval"], rejected: [{ method: "fine-tuning", reasons: ["only-facts-missing"] }], missing: [] });
  assert.deepEqual(against({ gap: "facts", knowledge: { updatesPerMonth: 1, perUserAccess: true } }), ["only-facts-missing", "facts-change", "needs-access-control"], "會變的事實和權限，都不能放進模型裡");
});

test("3. 文件很短就放進 prompt，但要分使用者時不行", () => {
  assert.deepEqual(run({ gap: "facts", knowledge: { tokens: 20_000 } }).steps, ["prompt"], "剛好等於上限，放得下");
  assert.deepEqual(against({ gap: "facts", knowledge: { tokens: 20_000 } }, "retrieval"), ["fits-in-prompt"]);
  assert.deepEqual(run({ gap: "facts", knowledge: { tokens: 20_001 } }).steps, ["prompt", "retrieval"]);
  assert.deepEqual(run({ gap: "facts", knowledge: { tokens: 10, perUserAccess: true } }).steps, ["prompt", "retrieval"], "整份放進 prompt，每個人都看得到全部");
});

test("4. 兩者都缺：檢索補事實，微調改做法，可以一起用", () => {
  assert.deepEqual(run({ gap: "both", knowledge: { updatesPerMonth: 9, perUserAccess: true } }), { steps: ["prompt", "retrieval", "fine-tuning"], rejected: [], missing: [] }, "事實交給檢索，文件常更新就不是反對微調的理由");
  assert.deepEqual(run({ gap: "both", knowledge: { tokens: 5 } }).steps, ["prompt", "fine-tuning"]);
});

test("5. 不能微調的理由要全部列出，順序固定", () => {
  assert.deepEqual(against({ promptTried: false, specChangesPerMonth: 2, mayTrainOnData: false, examples: 49, evalCases: 29 }), ["prompt-not-tried", "spec-changing", "training-not-allowed", "too-few-examples", "too-few-evals"], "只說第一個，使用者會改一個、再被擋一次");
  assert.deepEqual(against({ gap: "facts", promptTried: false }), ["only-facts-missing", "prompt-not-tried"]);
});

test("6. 剛好在門檻上算通過", () => {
  assert.deepEqual(run({ specChangesPerMonth: 1, examples: 50, evalCases: 30 }).steps, ["prompt", "fine-tuning"]);
  assert.deepEqual(against({ specChangesPerMonth: 2 }), ["spec-changing"]);
});

test("7. 測試題不夠，不管哪種做法都要補", () => {
  assert.deepEqual(run({ gap: "facts", evalCases: 10, examples: 0 }).missing, [{ what: "eval-cases", short: 20 }], "只缺事實時，不需要收集訓練例子");
  assert.deepEqual(run({ evalCases: 10 }).missing, [{ what: "eval-cases", short: 20 }]);
  assert.deepEqual(run({ evalCases: 0, examples: 8 }).missing, [{ what: "eval-cases", short: 30 }, { what: "examples", short: 42 }]);
});

test("8. 微調還有別的理由不能做時，不要叫人去收集例子", () => {
  assert.deepEqual(run({ examples: 8 }).missing, [{ what: "examples", short: 42 }]);
  for (const change of [{ promptTried: false }, { specChangesPerMonth: 5 }, { mayTrainOnData: false }]) {
    assert.deepEqual(run({ examples: 8, ...change }).missing, [], `收集了也用不到：${JSON.stringify(change)}`);
  }
});

test("9. 拒絕不合理的輸入", () => {
  for (const bad of [-1, 1.5, NaN, Infinity]) {
    for (const change of [{ examples: bad }, { evalCases: bad }, { specChangesPerMonth: bad }, { knowledge: { tokens: bad } }, { knowledge: { updatesPerMonth: bad } }]) {
      assert.throws(() => run(change), { name: "Error", message: /^(?!TODO)/ }, JSON.stringify(change));
    }
    for (const key of ["promptTokens", "minExamples", "minEvalCases", "maxSpecChanges"] as const) assert.throws(() => run({}, { [key]: bad }), { message: /^(?!TODO)/ }, `${key}：${bad}`);
  }
  for (const key of ["promptTokens", "minExamples", "minEvalCases"] as const) assert.throws(() => run({}, { [key]: 0 }), { message: /^(?!TODO)/ }, `${key} 不可以是 0`);
  for (const gap of ["facts", "both"] as const) assert.throws(() => run({ gap, knowledge: { tokens: 0 } }), { message: /^(?!TODO)/ }, "說缺少事實，卻沒有文件可以查");
  assert.doesNotThrow(() => run({ knowledge: { tokens: 0 } }, { maxSpecChanges: 0 }));
});

test("10. 不修改輸入，每次回傳新的物件", () => {
  const input = Object.freeze({ ...need({ gap: "facts" }), knowledge: Object.freeze(need().knowledge) });
  const limits = Object.freeze({ ...LIMITS });
  const first = advise(input, limits);
  first.steps.push("fine-tuning");
  first.rejected[0]!.reasons.length = 0;
  first.missing.push({ what: "examples", short: 1 });
  assert.deepEqual(advise(input, limits), { steps: ["prompt", "retrieval"], rejected: [{ method: "fine-tuning", reasons: ["only-facts-missing"] }], missing: [] });
});
