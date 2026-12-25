import assert from "node:assert/strict";
import test from "node:test";
import { fixedChunks, METHODS, POLICY, QUESTIONS, search } from "./main.ts";

/** 每一題少了哪些必要的字。 */
const missing = (method: string) => QUESTIONS.map(({ terms, needs }) => needs.filter((n) => !search(METHODS[method]!, terms).text.includes(n)));

test("固定長度把規定從中間切開", () => {
  assert.deepEqual(missing("固定 45 字"), [["不適用"], ["金卡", "免費"]]);
});

test("重疊救回一題，另一題還是壞的", () => {
  assert.deepEqual(missing("固定 45 字，重疊 10 字"), [[], ["金卡", "免費"]]);
});

test("換一個大小，剛好全對", () => {
  assert.deepEqual(missing("固定 60 字"), [[], []]);
});

test("依結構切，段落完整，但不知道自己在講什麼", () => {
  assert.deepEqual(missing("依結構"), [["生鮮食品", "不適用"], ["退貨運費"]]);
  assert.deepEqual(missing("依結構，加上章節"), [[], []]);
});

test("重疊的內容要多存一份，結尾不會多出重複的段落", () => {
  const plain = fixedChunks(POLICY, 45, 0);
  assert.equal(plain.join(""), POLICY);
  assert.ok(METHODS["固定 45 字，重疊 10 字"]!.join("").length > POLICY.length);
  assert.deepEqual(fixedChunks("abcdef", 4, 2), ["abcd", "cdef"]);
});
