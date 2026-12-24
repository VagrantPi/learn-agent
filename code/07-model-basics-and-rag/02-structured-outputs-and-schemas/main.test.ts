import assert from "node:assert/strict";
import test from "node:test";
import { CASES, extract, scripted } from "./main.ts";

const play = async (index: number, options = {}) => {
  const { input, strict, steps } = CASES[index]!;
  const llm = scripted(...steps);
  return { outcome: await extract(llm, input, { strict, ...options }), requests: llm.requests };
};

test("一次就成功，請求帶著 schema", async () => {
  const { outcome, requests } = await play(0);
  assert.equal(outcome.status, "ok");
  assert.equal(outcome.calls, 1);
  assert.equal(requests[0]!.output_config?.format?.type, "json_schema");
});

test("包了 Markdown，把錯誤交回去重試一次", async () => {
  const { outcome, requests } = await play(1);
  assert.deepEqual([outcome.status, outcome.calls], ["ok", 2]);
  assert.equal(requests[0]!.output_config, undefined, "這個情境只靠 prompt");
  assert.match(JSON.stringify(requests[1]!.messages.at(-1)), /不是合法的 JSON/);
});

test("重試次數用完，轉給人", async () => {
  const { outcome } = await play(1, { maxRetries: 0 });
  assert.deepEqual([outcome.status, outcome.calls], ["needs_human", 1]);
});

test("被截斷時不解析，也不重問", async () => {
  const { outcome } = await play(2);
  assert.deepEqual(outcome, { status: "truncated", errors: ["沒有正常結束：max_tokens"], calls: 1 });
});

test("拒絕不是格式錯誤", async () => {
  const outcome = await extract(scripted({ text: "我不能協助這件事。", stop: "refusal" }), "…");
  assert.deepEqual([outcome.status, outcome.calls], ["refused", 1]);
});

test("格式全對，但不合理，由業務規則擋下", async () => {
  const { outcome } = await play(3);
  assert.deepEqual(outcome, { status: "needs_human", errors: ["結束日 2027-03-08 早於開始日 2027-03-10", "時數是 -24，要大於 0"], calls: 1 });
});

test("一次回報全部的格式錯誤", async () => {
  const outcome = await extract(scripted({ text: '{"type":"特休","startDate":"3/8","hours":"24","note":"謝謝"}' }), "…", { maxRetries: 0 });
  assert.ok(outcome.status !== "ok");
  assert.deepEqual(outcome.errors, ["缺少欄位 endDate", "多了欄位 note", "type 只能是 annual、sick、personal", "startDate 要寫成 YYYY-MM-DD", "hours 要是數字"]);
});
