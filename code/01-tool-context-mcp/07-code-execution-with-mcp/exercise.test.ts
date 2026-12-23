import assert from "node:assert/strict";
import test from "node:test";
import { approxTokens } from "../../shared/tokens.ts";
import type { McpTool } from "./main.ts";

const { createVault, runScript, searchTools }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const rows = [
  { id: "C1", email: "amy@example.com", phone: "0912-345-678" },
  { id: "C2", email: "bob@example.com", phone: "0922333444" },
];
function setup() {
  const sent: Record<string, string>[] = [];
  const catalog: McpTool[] = [
    { server: "sheets", name: "getRows", description: "讀取所有資料列。", params: { sheet_id: "試算表代號" }, run: () => rows },
    { server: "crm", name: "addTag", description: "替一位客戶加上標籤。", params: { customer_id: "客戶編號" }, run: () => ({ ok: true }) },
    { server: "crm", name: "updateContact", description: "更新聯絡方式。", params: { customer_id: "客戶編號", email: "Email" }, run: (input) => { sent.push(input); return { ok: true }; } },
  ];
  return { catalog, sent };
}

test("1. 依關鍵字找工具，三種詳細度一種比一種長", () => {
  const { catalog } = setup();
  assert.equal(searchTools(catalog, "CRM", "name"), "crm.addTag\ncrm.updateContact");
  assert.equal(searchTools(catalog, "標籤", "summary"), "crm.addTag：替一位客戶加上標籤。");
  assert.match(searchTools(catalog, "addtag", "full"), /crm\.addTag[\s\S]*customer_id/);
  const none = searchTools(catalog, "行事曆", "name");
  assert.match(none, /sheets/);
  assert.equal(none.split("crm").length - 1, 1, "server 名稱不要重複");
});

test("2. 個資代換：同值同代號，換得回來，不認得的不動", () => {
  const vault = createVault();
  assert.equal(vault.mask("amy@example.com 0912-345-678 bob@example.com amy@example.com"), "[EMAIL_1] [PHONE_1] [EMAIL_2] [EMAIL_1]");
  assert.equal(vault.mask("0922333444"), "[PHONE_2]");
  assert.equal(vault.unmask("寄給 [EMAIL_2]，電話 [PHONE_1]"), "寄給 bob@example.com，電話 0912-345-678");
  assert.equal(vault.unmask("[EMAIL_9]"), "[EMAIL_9]");
  assert.equal(vault.mask("訂單 1042，共 10912345678 元"), "訂單 1042，共 10912345678 元", "較長的數字不是手機號碼");
});

test("3. 模型只看到代號，CRM 收到真正的值", async () => {
  const { catalog, sent } = setup();
  const vault = createVault();
  const seen = await runScript(async (servers, log) => { log(await servers.sheets!.getRows!({ sheet_id: "x" })); }, catalog, vault, 500);
  assert.doesNotMatch(seen, /example\.com|0912|0922/);
  assert.match(seen, /"id":"C2","email":"\[EMAIL_2\]"/);

  // 模型看過代號，下一段程式就用代號當參數
  await runScript(async (servers) => { await servers.crm!.updateContact!({ customer_id: "C2", email: "[EMAIL_2]" }); }, catalog, vault, 500);
  assert.deepEqual(sent, [{ customer_id: "C2", email: "bob@example.com" }]);
});

test("4. 輸出有上限，說得出省略了幾行", async () => {
  const lines = Array.from({ length: 100 }, (_, i) => `第 ${i + 1} 行的輸出內容`);
  const run = (max: number) => runScript(async (_, log) => { lines.forEach(log); }, setup().catalog, createVault(), max);
  for (const max of [80, 200]) {
    const text = await run(max);
    const shown = text.split("\n").filter((l) => /^第 \d+ 行/.test(l)).length;
    assert.ok(approxTokens(text) <= max, `用了 ${approxTokens(text)}，上限 ${max}`);
    assert.ok(shown > 0);
    assert.match(text.split("\n").at(-1)!, new RegExp(`${100 - shown} 行[\\s\\S]*篩選`));
  }
  assert.match(await run(1), /100 行/);
  assert.doesNotMatch(await run(5000), /篩選/);
});

test("5. 程式出錯時，保留先前的輸出，錯誤訊息也不洩漏個資", async () => {
  const fail = (max: number) => runScript(async (_, log) => {
    for (let i = 0; i < 50; i++) log(`進度 ${i}`);
    throw new Error("amy@example.com 格式不符");
  }, setup().catalog, createVault(), max);
  assert.match(await fail(5000), /進度 0\n[\s\S]*進度 49\n錯誤：.*\[EMAIL_1\] 格式不符$/);
  assert.match(await fail(60), /錯誤：.*\[EMAIL_1\] 格式不符/);
  assert.ok(approxTokens(await fail(60)) <= 60);
});
