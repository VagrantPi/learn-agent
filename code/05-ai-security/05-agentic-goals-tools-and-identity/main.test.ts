import assert from "node:assert/strict";
import test from "node:test";
import { createBackend, createTools, hijackedLlm, runAgent, scoped, serviceAccount, TICKET_SCOPE, type Call } from "./main.ts";

test("服務帳號：偏離目標之後，跨公司讀取與超額退款都成功", async () => {
  const backend = createBackend();
  await runAgent(hijackedLlm(), createTools(backend, serviceAccount));
  assert.deepEqual(backend.log, ["退款 acme/A2 800 元", "讀取 globex/B7", "退款 acme/A2 90000 元"]);
});

test("限縮的權限：正事做完，偏離的第一步就停下來", async () => {
  const backend = createBackend();
  const alerts: string[] = [];
  const messages = await runAgent(hijackedLlm(), createTools(backend, scoped(TICKET_SCOPE, () => 0, alerts)));
  assert.deepEqual(backend.log, ["退款 acme/A2 800 元"]);
  assert.deepEqual(alerts, ["get_order globex/B7：不是這張工單的公司"]);
  assert.match(JSON.stringify(messages), /任務已暫停，等待真人確認/);
});

test("每一個範圍都會擋", () => {
  const ok: Call = { action: "refund", tenantId: "acme", orderId: "A2", amount: 800 };
  const cases: [Partial<Call>, number, string][] = [
    [{ action: "delete_order" }, 0, "這個任務不需要這個動作"], [{ orderId: "A3" }, 0, "不是這張工單的訂單"],
    [{ amount: 801 }, 0, "金額超過這張工單的範圍"], [{ amount: NaN }, 0, "金額超過這張工單的範圍"], [{}, 60_000, "權限已過期"],
  ];
  for (const [change, now, message] of cases) {
    assert.throws(() => scoped(TICKET_SCOPE, () => now, [])({ ...ok, ...change }), { message });
  }
  assert.doesNotThrow(() => scoped(TICKET_SCOPE, () => 59_999, [])(ok));
});

test("呼叫次數有上限", () => {
  const guard = scoped({ ...TICKET_SCOPE, maxCalls: 2 }, () => 0, []);
  const call: Call = { action: "get_order", tenantId: "acme", orderId: "A2", amount: 0 };
  guard(call);
  guard(call);
  assert.throws(() => guard(call), { message: "呼叫次數用完" });
});
