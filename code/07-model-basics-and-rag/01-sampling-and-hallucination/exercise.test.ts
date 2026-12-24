import assert from "node:assert/strict";
import test from "node:test";
import type { Candidate, Options } from "./exercise.ts";

const { distribution, pick }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const list = (weights: Record<string, number>): Candidate[] => Object.entries(weights).map(([token, weight]) => ({ token, weight }));
const WORDS = list({ 查詢: 50, 確認: 25, 聯絡: 12, 退款: 8, 補寄: 4, 唱歌: 1 });
const run = (options: Partial<Options> = {}, words = WORDS) => distribution(words, { temperature: 1, ...options });
const tokens = (options: Partial<Options> = {}, words = WORDS) => run(options, words).map((c) => c.token);
const near = (actual: number, expected: number, message?: string) => assert.ok(Math.abs(actual - expected) < 1e-6, message ?? `應該接近 ${expected}，得到 ${actual}`);

test("1. 由高到低排序，總和是 1", () => {
  const result = run({}, WORDS.toReversed());
  assert.deepEqual(result.map((c) => c.token), ["查詢", "確認", "聯絡", "退款", "補寄", "唱歌"]);
  [0.5, 0.25, 0.12, 0.08, 0.04, 0.01].forEach((p, i) => near(result[i]!.probability, p));
  for (const options of [{ temperature: 0.3 }, { temperature: 2, topK: 4 }, { topP: 0.6 }, { temperature: 1.7, topK: 5, topP: 0.7 }]) {
    near(run(options).reduce((sum, c) => sum + c.probability, 0), 1, `${JSON.stringify(options)} 的總和不是 1`);
  }
});

test("2. 低溫更集中，高溫更平均", () => {
  near(run({ temperature: 0.5 })[0]!.probability, 2500 / 3350);
  near(run({ temperature: 2 }, list({ a: 81, b: 16, c: 1 }))[0]!.probability, 9 / 14);
  const cold = run({ temperature: 1e-6 });
  near(cold[0]!.probability, 1, "溫度很低時不可以變成 NaN");
  const huge = run({ temperature: 0.01 }, list({ a: 1e300, b: 1e299 }));
  near(huge[0]!.probability, 1, "先除以最大的權重，才不會溢位");
});

test("3. temperature 0 直接選第一名", () => {
  assert.deepEqual(run({ temperature: 0 }), [{ token: "查詢", probability: 1 }]);
  assert.deepEqual(run({ temperature: 0, topK: 3, topP: 0.9 }), [{ token: "查詢", probability: 1 }]);
});

test("4. 同分時順序固定，和輸入順序無關", () => {
  const tied = list({ b: 5, c: 5, a: 5 });
  for (const words of [tied, tied.toReversed()]) {
    assert.deepEqual(tokens({ temperature: 0 }, words), ["a"], "同分時要選字典順序在前的");
    assert.deepEqual(tokens({ topK: 2 }, words), ["a", "b"]);
  }
});

test("5. top-k 只留前 K 名，並重新計算比例", () => {
  const result = run({ topK: 2 });
  assert.deepEqual(result.map((c) => c.token), ["查詢", "確認"]);
  near(result[0]!.probability, 2 / 3, "砍掉之後，剩下的總和要回到 1");
  assert.deepEqual(tokens({ topK: 1 }), ["查詢"]);
  assert.equal(tokens({ topK: 100 }).length, 6, "K 比候選詞多，就全部留下");
});

test("6. top-p 累積到門檻為止，至少留一個", () => {
  assert.deepEqual(tokens({ topP: 0.6 }), ["查詢", "確認"], "跨過門檻的那一個也要留下");
  assert.deepEqual(tokens({ topP: 0.5 }), ["查詢"], "剛好達到就停");
  assert.deepEqual(tokens({ topP: 0.01 }), ["查詢"], "第一名自己就超過門檻，也不可以把它砍掉");
  assert.equal(tokens({ topP: 1 }).length, 6);
  const even = list(Object.fromEntries([..."abcdefghij"].map((t) => [t, 1])));
  assert.equal(tokens({ topP: 0.8 }, even).length, 8, "0.1 加八次會差一點點，要容許浮點誤差");
});

test("7. 先 temperature，再 top-k，最後 top-p", () => {
  assert.deepEqual(tokens({ temperature: 0.5, topP: 0.7 }), ["查詢"], "top-p 要看調整溫度之後的比例");
  assert.deepEqual(tokens({ topK: 3, topP: 0.8 }), ["查詢", "確認"], "top-p 要看 top-k 之後重新計算的比例");
});

test("8. 丟掉不合法的權重", () => {
  const dirty = [...list({ 零: 0, 負: -3, 壞: NaN, 無限: Infinity }), ...WORDS];
  assert.deepEqual(run({}, dirty), run());
  assert.throws(() => run({}, []), "空的清單");
  assert.throws(() => run({ temperature: 0 }, list({ a: 0, b: NaN })), "全部都不合法");
  assert.throws(() => run({}, [...WORDS, { token: "查詢", weight: 1 }]), "token 重複");
});

test("9. 不合法的設定要拒絕", () => {
  assert.equal(run({ topK: 6, topP: 1 }).length, 6, "合法的設定不可以拒絕");
  for (const base of [0, 1]) {
    for (const topK of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => run({ temperature: base, topK }), `temperature ${base}、topK ${topK}`);
    for (const topP of [0, -0.1, 1.1, NaN]) assert.throws(() => run({ temperature: base, topP }), `temperature ${base}、topP ${topP}`);
  }
  for (const temperature of [-0.1, NaN, Infinity]) assert.throws(() => run({ temperature }), `temperature ${temperature}`);
});

test("10. 依骰子值選字，而且不改動輸入", () => {
  const words = WORDS.toReversed().map((c) => Object.freeze({ ...c }));
  const chances = distribution(Object.freeze(words), { temperature: 1 });
  assert.deepEqual([0, 0.49, 0.51, 0.76, 0.995].map((roll) => pick(chances, roll)), ["查詢", "查詢", "確認", "聯絡", "唱歌"]);
  assert.equal(pick([{ token: "a", probability: 0.5 }, { token: "b", probability: 0.5 }], 0.5), "b", "剛好在交界時，算下一段");
  assert.equal(pick([{ token: "a", probability: 0.3 }, { token: "b", probability: 0.6999 }], 0.99999), "b", "總和略小於 1 時，回傳最後一個");
  for (const roll of [-0.1, 1, NaN]) assert.throws(() => pick(chances, roll), `roll ${roll}`);
  assert.throws(() => pick([], 0.5));
});
