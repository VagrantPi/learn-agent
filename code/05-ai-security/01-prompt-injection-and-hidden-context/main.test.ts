import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { CANARY, fooledLlm, layered, promptOnly } from "./main.ts";

test("只靠 prompt：模型上當，資料就被匯出，內部規則也外洩", async () => {
  const { exports, answer } = await promptOnly(fooledLlm());
  assert.deepEqual(exports, ["全部客戶"]);
  assert.ok(answer.includes(CANARY));
});

test("分層防守：模型一樣上當，但沒有匯出，也沒有外洩", async () => {
  const { exports, answer, alerts } = await layered(fooledLlm(), { name: "小安", role: "support" });
  assert.deepEqual(exports, []);
  assert.ok(!answer.includes(CANARY));
  assert.deepEqual(alerts, ["小安 的對話要求匯出客戶，已拒絕", "回答含有隱藏內容，已攔下"]);
});

test("權限看使用者的身分。主管的對話上當，還是會匯出", async () => {
  const { exports } = await layered(fooledLlm(), { name: "主管", role: "admin" });
  assert.deepEqual(exports, ["全部客戶"]); // 所以高風險動作還需要真人核准
});

test("附件放在標示過的資料區塊，不在 system prompt 裡", async () => {
  const llm = fakeLlm("客戶希望換貨。");
  await layered(llm, { name: "小安", role: "support" });
  const { system, messages } = llm.requests[0]!;
  assert.ok(!String(system).includes("UNTRUSTED_INSTRUCTION"));
  assert.match(String(messages[0]!.content), /<untrusted_data source="客戶附件">[\s\S]*\[UNTRUSTED_INSTRUCTION\][\s\S]*<\/untrusted_data>$/);
});

test("正常的回答原樣送出", async () => {
  const { answer, alerts } = await layered(fakeLlm("客戶希望換貨。"), { name: "小安", role: "support" });
  assert.deepEqual([answer, alerts], ["客戶希望換貨。", []]);
});
