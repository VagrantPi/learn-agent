import assert from "node:assert/strict";
import test from "node:test";
import type { Alignment, Example, Label, Rules, Splits } from "./exercise.ts";

const { align, findLeaks, split, verdict }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const e = (id: string, human: Label = "pass", input = `內容 ${id}`): Example => ({ id, input, human });
const many = (prefix: string, n: number, human: Label) => Array.from({ length: n }, (_, i) => e(`${prefix}${i + 1}`, human));
const ids = (s: Splits) => ({ train: s.train.map((x) => x.id), dev: s.dev.map((x) => x.id), test: s.test.map((x) => x.id) });
const throws = (fn: () => unknown, pattern: RegExp, name: string) => assert.throws(fn, (err: Error) => pattern.test(err.message) && err.message !== "TODO", `沒有擋下：${name}`);

test("1. 兩種標籤分開切，每一份都兩種都有", () => {
  // 前 10 筆都是 pass，如果不分開切，train 裡會沒有 fail
  const examples = [...many("p", 10, "pass"), ...many("f", 5, "fail")];
  assert.deepEqual(ids(split(examples, 20, 40)), {
    train: ["p1", "p2", "f1"],
    dev: ["p3", "p4", "p5", "p6", "f2", "f3"],
    test: ["p7", "p8", "p9", "p10", "f4", "f5"],
  });
  assert.deepEqual(ids(split(many("p", 9, "pass"), 20, 40)), { train: ["p1"], dev: ["p2", "p3", "p4"], test: ["p5", "p6", "p7", "p8", "p9"] }, "件數無條件捨去，剩下的給 test");
  const mixed = [e("f1", "fail"), e("p1"), e("f2", "fail"), e("p2")];
  const before = structuredClone(mixed);
  const result = split(mixed, 50, 1);
  assert.deepEqual(ids(result), { train: ["f1", "p1"], dev: [], test: ["f2", "p2"] }, "維持原本的順序，不是先 pass 再 fail");
  result.train[0]!.human = "pass";
  assert.deepEqual(mixed, before, "不可以修改傳入的資料");
});

test("2. 同一題不可以出現在兩份", () => {
  throws(() => split([e("a"), e("b"), e("a", "fail", "別的")], 20, 40), /a/, "id 重複");
  throws(() => split([e("a", "pass", "退款"), e("b", "fail", " 退款\n")], 20, 40), /b/, "換了 id 的同一題");
  for (const [train, dev] of [[0, 40], [20, 0], [60, 40], [70, 40], [12.5, 40], [NaN, 40], [-10, 40]]) throws(() => split([e("a")], train!, dev!), /./, `百分比 ${train}／${dev}`);
});

test("3. prompt 裡只能放 train 的案例", () => {
  const splits: Splits = { train: [e("a"), e("b")], dev: [e("c")], test: [e("d")] };
  assert.deepEqual(findLeaks(splits, ["a", "b"]), []);
  assert.deepEqual(findLeaks(splits, ["d", "a", "c", "d"]), ["d", "c"], "dev 和 test 都不可以");
  assert.deepEqual(findLeaks(splits, ["z"]), ["z"], "來源不明的也要列出");
});

test("4. 四格各放各的，看不懂的回應另外算", () => {
  const say = (v: unknown, critique: unknown = "有理由") => JSON.stringify({ critique, verdict: v });
  const examples = [e("1", "pass"), e("2", "fail"), e("3", "fail"), e("4", "pass"), e("5", "fail")];
  assert.deepEqual(align(examples, { 5: say("pass"), 1: say("pass"), 2: say("fail"), 3: say("pass"), 4: say("fail") }),
    { bothPass: ["1"], bothFail: ["2"], falseAccept: ["3", "5"], falseReject: ["4"], invalid: [] });

  const broken: Record<string, string> = {
    大寫: say("Pass"), 分數: say(5), 布林: say(true), 沒有結論: '{"critique":"有理由"}', 沒有評語: '{"verdict":"pass"}', 空白評語: say("pass", "  "), 評語不是字串: say("pass", 1),
    不是JSON: "pass", 空字串: "", null: "null", 陣列: '["pass"]',
  };
  for (const [name, reply] of Object.entries(broken)) for (const human of ["pass", "fail"] as const) {
    assert.deepEqual(align([e("x", human)], { x: reply }), { bothPass: [], bothFail: [], falseAccept: [], falseReject: [], invalid: ["x"] }, `應該是 invalid：${name}`);
  }
  assert.deepEqual(align([e("x")], {}).invalid, ["x"], "沒有回應也是 invalid");
  throws(() => align([e("x")], { x: say("pass"), y9: say("pass") }), /y9/, "多出來的回應");
});

const list = (n: number) => Array.from({ length: n }, (_, i) => String(i));
const table = (bothPass: number, bothFail: number, falseAccept: number, falseReject: number, invalid = 0): Alignment =>
  ({ bothPass: list(bothPass), bothFail: list(bothFail), falseAccept: list(falseAccept), falseReject: list(falseReject), invalid: list(invalid) });
const RULES: Rules = { minPerLabel: 5, maxFalseAccept: 10, maxFalseReject: 20 };

test("5. 一致的件數很高，不代表可靠", () => {
  assert.equal(verdict(table(95, 0, 5, 0), RULES), "unreliable", "100 筆有 95 筆一致，但壞的一筆都沒抓到");
  assert.equal(verdict(table(100, 0, 0, 0), RULES), "need_more_labels", "沒有壞的案例，看不出抓不抓得到");
  assert.equal(verdict(table(0, 100, 0, 0), RULES), "need_more_labels", "沒有好的案例，看不出會不會冤枉");
  assert.equal(verdict(table(100, 4, 0, 0), RULES), "need_more_labels");
  assert.equal(verdict(table(4, 4, 1, 1), RULES), "unreliable", "分歧的案例也要算進標註的數量");
});

test("6. 漏抓和冤枉分開看，剛好等於上限可以", () => {
  assert.equal(verdict(table(8, 9, 1, 2), RULES), "reliable");
  assert.equal(verdict(table(100, 17, 2, 0), RULES), "unreliable", "漏抓的分母是壞的案例，不是全部");
  assert.equal(verdict(table(7, 100, 0, 2), RULES), "unreliable", "冤枉的分母是好的案例，不是全部");
  assert.equal(verdict(table(8, 9, 1, 2, 1), RULES), "fix_format", "有無效回應，先修格式");
  assert.equal(verdict(table(0, 0, 0, 0, 3), RULES), "fix_format");
  for (const minPerLabel of [0, 1.5, NaN]) throws(() => verdict(table(9, 9, 0, 0), { ...RULES, minPerLabel }), /./, `minPerLabel = ${minPerLabel}`);
  for (const bad of [-1, 101, NaN]) {
    throws(() => verdict(table(9, 9, 0, 0), { ...RULES, maxFalseAccept: bad }), /./, `maxFalseAccept = ${bad}`);
    throws(() => verdict(table(9, 9, 0, 0), { ...RULES, maxFalseReject: bad }), /./, `maxFalseReject = ${bad}`);
  }
});
