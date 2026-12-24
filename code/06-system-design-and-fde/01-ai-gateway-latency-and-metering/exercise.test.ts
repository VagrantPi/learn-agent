import assert from "node:assert/strict";
import test from "node:test";
import type { Call, Config, Failure, Request, Usage } from "./exercise.ts";

const { createGateway }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const PRICE = { input: 3_000_000, cached: 300_000, output: 15_000_000 };
const config = (change: Partial<Config> = {}): Config => ({
  prices: { s: { input: 100_000, cached: 10_000, output: 500_000 }, a: { ...PRICE }, b: { ...PRICE }, c: { ...PRICE } },
  routes: { small: ["s"], large: ["a", "b", "c"] },
  allowed: { shop: ["s", "a", "b", "c"], bank: ["s", "a", "c"], none: [] }, ...change,
});
const USAGE: Usage = { input: 1000, cached: 0, output: 500 };
const request = (change: Partial<Request> = {}): Request => ({ requestId: "r1", tenantId: "shop", feature: "回覆", tier: "large", prompt: "你好", ...change });

/** 照表回覆的供應商：寫了錯誤就失敗，其他都成功。calls 記下呼叫的順序。 */
function setup(errors: Record<string, Failure> = {}, usage: Usage = USAGE, change: Partial<Config> = {}) {
  const calls: string[] = [];
  const call: Call = async (id) => {
    calls.push(id);
    return id in errors ? { ok: false, error: errors[id]! } : { ok: true, text: `${id} 的回答`, usage: { ...usage } };
  };
  return { calls, errors, gateway: createGateway(config(change), call) };
}

test("1. 依任務分級選供應商", async () => {
  const { gateway, calls } = setup();
  assert.deepEqual(await gateway.handle(request({ tier: "small" })), { status: "ok", provider: "s", text: "s 的回答", failures: [] });
  assert.deepEqual(await gateway.handle(request({ requestId: "r2" })), { status: "ok", provider: "a", text: "a 的回答", failures: [] });
  assert.deepEqual(calls, ["s", "a"], "成功之後不可以再呼叫別家");
});

test("2. 暫時的錯誤才換下一家", async () => {
  for (const error of [429, 500, 503, 599, "timeout"] as Failure[]) {
    const { gateway, calls } = setup({ a: error });
    assert.deepEqual(await gateway.handle(request()), { status: "ok", provider: "b", text: "b 的回答", failures: [{ provider: "a", error }] }, `${error} 要換下一家`);
    assert.deepEqual(calls, ["a", "b"]);
  }
  const { gateway, calls } = setup({ a: 429, b: 503, c: "timeout" });
  const failures = [{ provider: "a", error: 429 }, { provider: "b", error: 503 }, { provider: "c", error: "timeout" }];
  assert.deepEqual(await gateway.handle(request()), { status: "exhausted", provider: null, text: null, failures });
  assert.deepEqual(calls, ["a", "b", "c"]);
  assert.deepEqual(gateway.ledger(), [], "沒有成功就不記帳");
});

test("3. 請求本身的錯誤要立刻停止", async () => {
  for (const error of [400, 401, 403, 404, 499, 600, "policy_block"] as Failure[]) {
    const { gateway, calls } = setup({ a: error });
    assert.deepEqual(await gateway.handle(request()), { status: "stopped", provider: null, text: null, failures: [{ provider: "a", error }] }, `${error} 不是暫時的問題，要停止`);
    assert.deepEqual(calls, ["a"]);
  }
  const { gateway, calls } = setup({ a: 429, b: 400 });
  assert.equal((await gateway.handle(request())).status, "stopped");
  assert.deepEqual(calls, ["a", "b"]);
});

test("4. 備援也要在租戶的允許清單裡", async () => {
  const bank = setup({ a: "timeout" });
  const reply = await bank.gateway.handle(request({ tenantId: "bank" }));
  assert.deepEqual(bank.calls, ["a", "c"], "銀行的資料不可以送給沒有簽約的 b");
  assert.equal(reply.provider, "c");
  const down = setup({ a: 500, c: 500 });
  assert.equal((await down.gateway.handle(request({ tenantId: "bank" }))).status, "exhausted");
  assert.deepEqual(down.calls, ["a", "c"]);
  const none = setup();
  assert.deepEqual(await none.gateway.handle(request({ tenantId: "none" })), { status: "not_allowed", provider: null, text: null, failures: [] });
  for (const tenantId of ["stranger", "constructor"]) await assert.rejects(none.gateway.handle(request({ tenantId })), /./, "不認識的租戶要拒絕");
  for (const change of [{ requestId: " " }, { tenantId: "" }, { feature: "  " }]) await assert.rejects(none.gateway.handle(request(change)), /./, "空白的欄位會讓帳算不清楚");
  assert.deepEqual(none.calls, []);
});

test("5. 費用是整數，三種 token 分開計價，只進位一次", async () => {
  const cost = async (usage: Usage, tier: "small" | "large" = "large") => {
    const { gateway } = setup({}, usage);
    await gateway.handle(request({ tier }));
    return gateway.ledger()[0]!.costMicro;
  };
  assert.equal(await cost(USAGE), 10_500);
  assert.equal(await cost({ input: 0, cached: 1000, output: 0 }), 300, "cached 比較便宜");
  assert.equal(await cost({ input: 1, cached: 1, output: 1 }, "small"), 1, "先加總再進位，不要各自進位");
  assert.equal(await cost({ input: 1, cached: 0, output: 0 }, "small"), 1, "0.1 也要進位成 1，不是四捨五入");
  assert.equal(await cost({ input: 0, cached: 0, output: 0 }), 0);
  const { gateway } = setup({ a: 429 }, { input: 10, cached: 20, output: 30 });
  await gateway.handle(request());
  assert.deepEqual(gateway.ledger(), [{ requestId: "r1", tenantId: "shop", feature: "回覆", provider: "b", input: 10, cached: 20, output: 30, costMicro: 486 }]);
});

test("6. 不合法的用量與設定都要拒絕", async () => {
  for (const field of ["input", "cached", "output"]) for (const bad of [-1, NaN, 1.5, Infinity]) {
    const { gateway, calls } = setup({}, { ...USAGE, [field]: bad });
    await assert.rejects(gateway.handle(request()), /./, `${field} 是 ${bad}，不可以記帳`);
    assert.deepEqual(gateway.ledger(), []);
    assert.deepEqual(calls, ["a"], "已經有回答了，不可以再花錢換一家");
  }
  for (const bad of [-1, NaN, 0.3]) assert.throws(() => setup({}, USAGE, { prices: { ...config().prices, a: { ...PRICE, cached: bad } } }), `價格是 ${bad}`);
  assert.throws(() => setup({}, USAGE, { routes: { small: ["s"], large: ["沒有價格的"] } }));
});

test("7. 同一個 requestId 只記一筆", async () => {
  const { gateway, calls } = setup();
  const first = await gateway.handle(request());
  assert.deepEqual(await gateway.handle(request()), first);
  assert.deepEqual(calls, ["a"], "重送時又呼叫了一次");
  for (const change of [{ prompt: "別的" }, { tenantId: "bank" }, { feature: "分類" }, { tier: "small" }] as Partial<Request>[]) await assert.rejects(gateway.handle(request(change)), /./, "內容不同，卻用了相同的 requestId");
  assert.equal(gateway.ledger().length, 1);

  const busy = setup();
  const both = await Promise.all([busy.gateway.handle(request()), busy.gateway.handle(request())]);
  assert.deepEqual(both[0], both[1]);
  assert.deepEqual(busy.calls, ["a"], "第一次還沒結束就重送，也不可以重複呼叫");
  assert.equal(busy.gateway.ledger().length, 1);
});

test("8. 沒有成功的可以重試", async () => {
  const retry = setup({ a: 400 });
  assert.equal((await retry.gateway.handle(request())).status, "stopped");
  delete retry.errors.a;
  assert.equal((await retry.gateway.handle(request())).status, "ok", "修好之後要能重試");
  const edited = setup({ a: 400 });
  await edited.gateway.handle(request());
  delete edited.errors.a;
  assert.equal((await edited.gateway.handle(request({ prompt: "改好的內容" }))).status, "ok", "沒有成功過，可以改內容再送");
  let broken = true;
  const gateway = createGateway(config(), async () => { if (broken) throw new Error("連線中斷"); return { ok: true, text: "好", usage: USAGE }; });
  await assert.rejects(gateway.handle(request()));
  broken = false;
  assert.equal((await gateway.handle(request())).status, "ok");
  assert.equal(gateway.ledger().length, 1);
});

test("9. 依租戶與功能彙總，而且外面改不動", async () => {
  const settings = config();
  const gateway = createGateway(settings, async (_, sent) => { sent.tenantId = "bank"; return { ok: true, text: "好", usage: USAGE }; });
  settings.prices.a!.input = 0;
  settings.routes.large.length = 0;
  settings.allowed.shop!.length = 0;
  const mine = request();
  const pending = gateway.handle(mine);
  mine.tenantId = "bank";
  const result = await pending;
  await gateway.handle(request({ requestId: "r2", feature: "分類" }));
  await gateway.handle(request({ requestId: "r3", tenantId: "bank", feature: "__proto__" }));
  assert.deepEqual(gateway.totals("tenantId"), { shop: { requests: 2, costMicro: 21_000 }, bank: { requests: 1, costMicro: 10_500 } });
  assert.deepEqual(Object.entries(gateway.totals("feature")).map(([k, v]) => [k, v.costMicro]), [["回覆", 10_500], ["分類", 10_500], ["__proto__", 10_500]]);
  result.text = "被改掉";
  result.failures.push({ provider: "x", error: 500 });
  gateway.ledger()[0]!.costMicro = 0;
  gateway.totals("tenantId").shop!.costMicro = 0;
  assert.deepEqual(await gateway.handle(request()), { status: "ok", provider: "a", text: "好", failures: [] });
  assert.equal(gateway.ledger()[0]!.costMicro, 10_500);
  assert.equal(gateway.totals("tenantId").shop!.costMicro, 21_000);
});
