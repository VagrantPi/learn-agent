import assert from "node:assert/strict";
import test from "node:test";
import { checkOutput, demo } from "./main.ts";

test("輸入被擋下時，完全沒有呼叫模型", async () => {
  const { traces, requests } = await demo();
  assert.deepEqual(traces.map((t) => [t.status, t.calls]), [["answered", 1], ["blocked", 0], ["answered", 1], ["answered", 2], ["fallback", 2], ["blocked", 0]]);
  assert.equal(requests.length, 6);
  assert.doesNotMatch(JSON.stringify(requests), /一萬元/);
});

test("卡號在送給模型之前就遮掉，紀錄裡也沒有", async () => {
  const { traces, requests } = await demo();
  assert.doesNotMatch(JSON.stringify([traces, requests]), /4111/);
  assert.match(traces[2]!.input, /\[卡號\]/);
});

test("重試時把原因告訴模型；次數用完就降級，不送出編造的答案", async () => {
  const { traces, requests } = await demo();
  assert.match(String(requests[3]!.system), /不是合法的 JSON/);
  assert.doesNotMatch(traces[4]!.reply, /90|60/);
});

test("輸出護欄：格式、依據與個資", () => {
  assert.equal(checkOutput("null").action, "retry");
  assert.equal(checkOutput('{"reply":"45 天內可以退"}').action, "retry");
  assert.deepEqual(checkOutput('{"reply":"請寄到 amy@shop.example"}'), { action: "redact", text: "請寄到 [信箱]" });
});

test("待審查的包含負面回饋與護欄出手的，也看得到誤傷", async () => {
  const { review } = await demo();
  assert.deepEqual(review.map((r) => r.trace.id), ["t2", "t4", "t5", "t6"]);
  assert.deepEqual(review[3]!.signals, ["explicit:thumbs_down"], "t6 是被誤擋的正常客人");
});
