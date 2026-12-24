import assert from "node:assert/strict";
import test from "node:test";
import { addInOrder, pick, reshape, ROLLS, VOTES } from "./main.ts";

const share = (settings: Parameters<typeof reshape>[1]) =>
  Object.fromEntries(reshape(VOTES, settings).map((c) => [c.token, Math.round(c.probability * 1000) / 10]));
const kinds = (settings: Parameters<typeof reshape>[1]) => new Set(ROLLS.map((roll) => pick(reshape(VOTES, settings), roll))).size;

test("temperature 1 不改變比例", () => {
  assert.deepEqual(share({ temperature: 1 }), { 查詢: 50, 確認: 25, 聯絡: 12, 退款: 8, 補寄: 4, 唱歌: 1 });
});

test("低溫讓第一名更集中，高溫讓冷門的詞有機會", () => {
  assert.equal(share({ temperature: 0.5 }).查詢, 74.6);
  assert.equal(share({ temperature: 2 }).查詢, 33.1);
  assert.equal(share({ temperature: 2 }).唱歌, 4.7);
  assert.ok(kinds({ temperature: 0.5 }) < kinds({ temperature: 2 }));
});

test("top-k 留固定的個數，top-p 留到累積夠了為止", () => {
  assert.deepEqual(Object.keys(share({ temperature: 2, topK: 3 })), ["查詢", "確認", "聯絡"]);
  assert.deepEqual(Object.keys(share({ temperature: 2, topP: 0.8 })), ["查詢", "確認", "聯絡", "退款"]);
  assert.deepEqual(Object.keys(share({ temperature: 0.5, topP: 0.8 })), ["查詢", "確認"], "分布集中時，top-p 自動留得比較少");
});

test("相同的骰子值，結果一定相同", () => {
  const list = reshape(VOTES, { temperature: 2 });
  assert.deepEqual(ROLLS.map((r) => pick(list, r)), ROLLS.map((r) => pick(list, r)));
});

test("只改相加的順序，第一名就換人", () => {
  assert.deepEqual(addInOrder().map((r) => r.winner), ["退貨", "換貨"]);
});
