import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { answer } from "./main.ts";

test("檢索：相關政策放進當輪訊息，無關的不放", async () => {
  const llm = fakeLlm("可以。");
  await answer(llm, [], "可以退款嗎？");
  const sent = JSON.stringify(llm.requests[0]!.messages);
  assert.match(sent, /全額退款/);
  assert.doesNotMatch(sent, /免運/);
});

test("工具：執行後把結果連同 id 送回模型", async () => {
  const llm = fakeLlm({ tool: "get_order", input: { order_id: "1042" } }, "已延遲 6 天，可以退款。");
  assert.equal(await answer(llm, [], "訂單 1042 在哪？"), "已延遲 6 天，可以退款。");
  assert.deepEqual(llm.requests[1]!.messages.at(-1), {
    role: "user",
    content: [{ type: "tool_result", tool_use_id: "call_1", content: "運送中，已延遲 6 天" }],
  });
  assert.deepEqual(llm.requests[1]!.tool_choice, { type: "none" });
});

test("工具失敗：把錯誤告訴模型，而不是讓程式掛掉", async () => {
  for (const input of [{ order_id: "999" }, { order_id: "constructor" }, {}]) {
    const llm = fakeLlm({ tool: "get_order", input }, "查不到這筆訂單。");
    await answer(llm, [], "訂單 999 在哪？");
    assert.match(JSON.stringify(llm.requests[1]!.messages.at(-1)), /"is_error":true/);
  }
});

test("記憶：第二輪帶著第一輪的對話，且舊內容原封不動", async () => {
  const llm = fakeLlm("可以。", "不用。");
  const history: Parameters<typeof answer>[1] = [];
  await answer(llm, history, "可以退款嗎？");
  await answer(llm, history, "要付運費嗎？");
  assert.equal(llm.requests[1]!.messages.length, 3);
  assert.deepEqual(llm.requests[1]!.messages[0], llm.requests[0]!.messages[0]);
});
