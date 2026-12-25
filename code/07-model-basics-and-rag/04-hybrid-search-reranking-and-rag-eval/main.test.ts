import assert from "node:assert/strict";
import test from "node:test";
import { fuse, METHODS, QUESTIONS, recallAt } from "./main.ts";

/** 每一題在前 k 名找到幾段。 */
const table = (method: string, k: number) => QUESTIONS.map((q) => recallAt(k, METHODS[method]!(q), q.relevant));

test("錯誤碼：關鍵字排第一，語意找到的是大致相關的說明", () => {
  assert.deepEqual(METHODS.關鍵字!(QUESTIONS[0]!), ["ts-999"]);
  assert.equal(METHODS.語意!(QUESTIONS[0]!)[0], "codes");
});

test("換句話說：語意找得到，關鍵字找到不相干的段落", () => {
  assert.deepEqual(METHODS.關鍵字!(QUESTIONS[1]!), ["account"]);
  assert.equal(METHODS.語意!(QUESTIONS[1]!)[0], "refund-time");
});

test("只有混合搜尋，三題的前 2 名都找齊", () => {
  assert.deepEqual(table("關鍵字", 2), ["1/1", "0/1", "2/2"]);
  assert.deepEqual(table("語意", 2), ["1/1", "1/1", "1/2"]);
  assert.deepEqual(table("混合", 2), ["1/1", "1/1", "2/2"]);
});

test("重排改變順序，但變不出沒找到的段落", () => {
  assert.deepEqual(table("混合", 1), ["1/1", "0/1", "1/2"]);
  assert.deepEqual(table("混合＋重排", 1), ["1/1", "1/1", "1/2"]);
  for (const q of QUESTIONS) assert.deepEqual(METHODS["混合＋重排"]!(q).toSorted(), METHODS.混合!(q).toSorted());
});

test("兩份名單都有的，贏過只在一份名單第一名的", () => {
  assert.deepEqual(fuse(["a", "b"], ["c", "b"]), ["b", "a", "c"]);
});
