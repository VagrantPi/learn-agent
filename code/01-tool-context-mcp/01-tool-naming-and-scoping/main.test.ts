import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { schemaTokens } from "../../shared/tokens.ts";
import { runAgent } from "../../00-foundations/08-agent-loop/main.ts";
import { accuracy, AGENT_SPECS, CASES, trackOrders, WRAPPERS, type Backend } from "./main.ts";

const backend: Backend = {
  findCustomer: async (email) => (email === "amy@example.com" ? { id: "9f2c-internal", name: "陳小美" } : undefined),
  listOrders: async () => [{ id: "1042", item: "藍牙耳機", status: "運送中" }, { id: "0987", item: "手機殼", status: "已送達" }],
  getShipment: async () => ({ location: "中壢轉運站", updated: "12-18" }),
};

test("合併並加上命名空間後，選對的比例提高，規格也變短", () => {
  assert.ok(accuracy(WRAPPERS, CASES) < accuracy(AGENT_SPECS, CASES));
  assert.equal(accuracy(AGENT_SPECS, CASES), 1);
  assert.ok(schemaTokens(AGENT_SPECS) < schemaTokens(WRAPPERS) * 0.7);
});

test("只把說明寫清楚、不合併，規格反而更長", () => {
  const verbose = WRAPPERS.map((s) => ({ ...s, description: `${s.description}客人問到相關問題，而且你已經知道需要的編號時使用。` }));
  assert.ok(schemaTokens(verbose) > schemaTokens(WRAPPERS));
});

test("一次呼叫完成三個 endpoint 的工作，內部編號不外流", async () => {
  const llm = fakeLlm({ tool: "shop_orders_track", input: { customer_email: "amy@example.com" } }, "耳機在中壢轉運站。");
  const result = await runAgent(llm, { system: "", tools: [trackOrders(backend)], approve: async () => false }, "耳機到哪了？");
  assert.equal(result.steps, 2);
  const seen = JSON.stringify(llm.requests[1]);
  assert.match(seen, /1042｜藍牙耳機｜運送中｜中壢轉運站/);
  assert.doesNotMatch(seen, /9f2c-internal/);
});

test("找不到客人時，說得出下一步", async () => {
  await assert.rejects(async () => trackOrders(backend).run({ customer_email: "x@example.com" }), /確認下單時使用的 Email/);
});
