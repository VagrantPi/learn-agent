import assert from "node:assert/strict";
import test from "node:test";
import { canFallback, costMicro, createDemo, Gateway, provider } from "./main.ts";

const PRICE = { input: 3_000_000, cached: 300_000, output: 15_000_000 };
const play = async () => {
  const demo = createDemo();
  const results = [];
  for (const [, request] of demo.requests) results.push(await demo.gateway.handle(request));
  return { ...demo, results };
};

test("主力限流就換備援，等待的時間算進第一個字", async () => {
  const { results } = await play();
  assert.deepEqual(results[1], { text: "A2 預計明天送達。", path: ["large-a：429", "large-b：成功"], ttftMs: 650, totalMs: 2650 });
});

test("重送同一個請求，只記一筆", async () => {
  const { gateway, results } = await play();
  assert.deepEqual(results[2], results[1]);
  assert.deepEqual([...gateway.ledger.keys()], ["r1", "r2"]);
  assert.deepEqual(gateway.totals("tenantId"), { "shop-a": 5738 });
  assert.deepEqual(gateway.totals("feature"), { 分類: 23, 客服回覆: 5715 });
});

test("備援沒有簽約，寧可轉真人也不送過去", async () => {
  const { results, backup } = await play();
  assert.deepEqual(results[3]!.path, ["large-a：timeout", "沒有可用的供應商"]);
  assert.ok(!JSON.stringify((backup.llm as unknown as { requests: unknown[] }).requests).includes("帳戶餘額"));
});

test("請求本身有問題，不換備援", async () => {
  const backup = provider("b", PRICE);
  const gateway = new Gateway({ small: [], large: [provider("a", PRICE, { error: 400, afterMs: 20 }), backup] }, { t: ["a", "b"] });
  const { path } = await gateway.handle({ requestId: "x", tenantId: "t", feature: "f", tier: "large", prompt: "?" });
  assert.deepEqual(path, ["a：400"]);
  assert.deepEqual([429, 500, 503, 599, "timeout" as const].map(canFallback), [true, true, true, true, true]);
  assert.deepEqual([400, 401, 403, 404, 600, "policy_block" as const].map(canFallback), [false, false, false, false, false, false]);
});

test("費用是整數，而且只進位一次", () => {
  assert.equal(costMicro({ input: 1000, cached: 0, output: 500 }, PRICE), 10_500, "0.0105 USD");
  assert.equal(costMicro({ input: 1, cached: 1, output: 0 }, { input: 500_000, cached: 500_000, output: 0 }), 1);
});
