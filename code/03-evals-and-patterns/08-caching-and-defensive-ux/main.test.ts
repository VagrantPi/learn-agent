import assert from "node:assert/strict";
import test from "node:test";
import { badKey, demo, goodKey, PAIRS, similarity } from "./main.ts";

test("只用問題當 key，B 店會拿到 A 店的規定，新 prompt 也不會生效", async () => {
  const { bad, calls } = await demo();
  assert.deepEqual(bad.map((r) => r.hit), [false, true, true, true, false]);
  assert.equal(bad[2]!.answer.text, "30 天內可以退貨。");
  assert.equal(calls.bad, 2);
});

test("完整的 key：該分開的分開，只差空白的仍然命中", async () => {
  const { good, calls } = await demo();
  assert.deepEqual(good.map((r) => r.hit), [false, true, false, false, false]);
  assert.equal(good[2]!.answer.text, "7 天內可以退貨。");
  assert.equal(calls.good, 4);
});

test("欄位不會黏在一起", () => {
  const ask = { tenantId: "a", model: "b", promptVersion: "c", question: "d" };
  assert.notEqual(goodKey({ ...ask, tenantId: "ab", model: "" }), goodKey({ ...ask, tenantId: "a", model: "b" }));
  assert.equal(badKey(ask), badKey({ ...ask, tenantId: "z" }));
});

test("兩筆不同的訂單，比兩句同義的話更「像」", () => {
  assert.ok(similarity(...PAIRS.different) > similarity(...PAIRS.same));
});

test("回應帶著狀態：假的來源不算，出錯時有出路", async () => {
  const { views } = await demo();
  assert.deepEqual([views.answered.status, views.unverified.status, views.degraded.status], ["answered", "unverified", "degraded"]);
  assert.deepEqual(views.unverified.sources, []);
  assert.ok(views.degraded.actions.includes("聯絡真人"));
});
