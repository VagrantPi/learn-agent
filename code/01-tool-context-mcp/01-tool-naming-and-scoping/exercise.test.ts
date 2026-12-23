import assert from "node:assert/strict";
import test from "node:test";
import { pickTool } from "../../shared/rule-model.ts";
import { schemaTokens } from "../../shared/tokens.ts";
import { CASES, CRUD, type Crm } from "./exercise.ts";
import { accuracy } from "./main.ts";

const { crmTools }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const crm: Crm = {
  searchCustomers: async (name) => (name === "王小明" ? [{ id: "C-101", name, city: "台北" }, { id: "C-205", name, city: "高雄" }] : []),
  getCustomer: async (id) => (id === "C-101" ? { id, name: "王小明", tier: "金卡" } : undefined),
  listTransactions: async () => [1, 2, 3, 4].map((n) => ({ date: `2026-12-0${5 - n}`, item: `商品${n}`, amount: n * 100 })),
  listNotes: async () => [1, 2, 3, 4].map((n) => ({ date: `2026-11-0${5 - n}`, text: `備註內容${n}` })),
};
const tool = (name: string, api = crm) => crmTools(api).find((t) => t.spec.name === name)!;
const context = (api: Crm) => tool("crm_customers_get_context", api).run({ customer_id: "C-101" });

test("1. 規格：兩個工具、必填參數，並寫出編號從哪裡來", () => {
  const specs = crmTools(crm).map((t) => t.spec);
  assert.deepEqual(specs.map((s) => s.name).sort(), ["crm_customers_get_context", "crm_customers_search"]);
  for (const s of specs) assert.equal((s.input_schema as { additionalProperties?: boolean }).additionalProperties, false);
  assert.deepEqual(tool("crm_customers_search").spec.input_schema.required, ["name"]);
  assert.deepEqual(tool("crm_customers_get_context").spec.input_schema.required, ["customer_id"]);
  assert.match(JSON.stringify(tool("crm_customers_get_context").spec), /crm_customers_search/);
});

test("2. 每個情境都選得到對的工具，規格也比 CRUD 短", () => {
  const specs = crmTools(crm).map((t) => t.spec);
  const wrong = CASES.filter((c) => !c.right.includes(pickTool(specs, c.request) ?? ""));
  assert.deepEqual(wrong.map((c) => `${c.request} → ${pickTool(specs, c.request) ?? "分不出來"}`), []);
  assert.ok(accuracy(CRUD, CASES) < 1);
  assert.ok(schemaTokens(specs) < schemaTokens(CRUD), `你的規格 ${schemaTokens(specs)}，CRUD ${schemaTokens(CRUD)}`);
});

test("3. 搜尋結果分得出同名的客人", async () => {
  const lines = (await tool("crm_customers_search").run({ name: "王小明" })).split("\n");
  assert.ok(lines.some((l) => /C-101/.test(l) && /台北/.test(l)));
  assert.ok(lines.some((l) => /C-205/.test(l) && /高雄/.test(l)));
  await assert.rejects(async () => tool("crm_customers_search").run({ name: "林大華" }), /林大華/);
});

test("4. 一次拿到完整背景，交易與備註各最多 3 筆", async () => {
  const text = await context(crm);
  for (const part of ["王小明", "金卡", "商品1", "商品3", "備註內容1", "備註內容3"]) assert.ok(text.includes(part), `少了 ${part}`);
  assert.doesNotMatch(text, /商品4|備註內容4/);
  await assert.rejects(async () => tool("crm_customers_get_context").run({ customer_id: "C-999" }), /crm_customers_search/);
});

test("5. 一個來源失敗，其他資料照樣回傳，並說明缺了什麼", async () => {
  const down = async () => { throw new Error("逾時"); };
  const noNotes = await context({ ...crm, listNotes: down });
  assert.match(noNotes, /備註暫時無法取得/);
  assert.match(noNotes, /商品1/);
  const noTransactions = await context({ ...crm, listTransactions: down });
  assert.match(noTransactions, /交易暫時無法取得/);
  assert.match(noTransactions, /備註內容1/);
});
