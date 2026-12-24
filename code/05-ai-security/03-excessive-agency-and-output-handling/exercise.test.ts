import assert from "node:assert/strict";
import test from "node:test";
import type { PolicyConfig, Request } from "./exercise.ts";

const { createPolicy, queryFromModel, renderLink }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const setup = () => {
  const clock = { now: 1000 };
  let n = 0;
  const config: PolicyConfig = {
    allowedTools: { orders: ["read", "refund"], reports: ["read"] },
    grants: { staff: ["orders.read"], lead: ["orders.read", "orders.refund", "orders.delete"] },
    highRisk: ["orders.refund"],
    approvalTtlMs: 100, now: () => clock.now, newToken: () => `token-${++n}`,
  };
  return { policy: createPolicy(config), clock, config };
};
const request = (role: string, tool: string, action: string, args: Record<string, unknown> = {}): Request => ({ role, tool, action, args });
const REFUND = request("lead", "orders", "refund", { orderId: "A2", amount: 800 });
const rejects = (run: () => unknown, message: string) => assert.throws(run, /^(?!Error: TODO)/, message);

test("1. 只能做有開放，而且角色有授權的動作", () => {
  const { policy } = setup();
  assert.deepEqual(policy.check(request("staff", "orders", "read")), { allowed: true, reason: "ok" });
  const cases: [Request, string][] = [
    [request("staff", "orders", "refund"), "not_granted"], [request("staff", "reports", "read"), "not_granted"],
    [request("訪客", "orders", "read"), "not_granted"], [request("constructor", "orders", "read"), "not_granted"], [request("Staff", "orders", "read"), "not_granted"],
    [request("lead", "orders", "delete"), "unknown_action"], [request("lead", "shell", "run"), "unknown_action"],
    [request("lead", "constructor", "read"), "unknown_action"], [request("lead", "orders", ""), "unknown_action"],
  ];
  for (const [req, reason] of cases) {
    assert.deepEqual(policy.check(req), { allowed: false, reason }, `${req.role} 不可以 ${req.tool}.${req.action}`);
  }
});

test("2. 高風險動作要有核准，而且只能用一次", () => {
  const { policy } = setup();
  assert.deepEqual(policy.check(REFUND), { allowed: false, reason: "needs_approval" }, "沒有令牌就不可以執行");
  assert.equal(policy.check(REFUND, "自己編的").allowed, false, "不可以接受不是我們發出的令牌");
  const token = policy.approve(REFUND);
  assert.equal(policy.check(REFUND).allowed, false, "核准過，但沒有帶令牌");
  assert.deepEqual(policy.check({ ...REFUND, args: { amount: 800, orderId: "A2" } }, token), { allowed: true, reason: "ok" }, "參數的順序不同，內容還是相同");
  assert.equal(policy.check(REFUND, token).allowed, false, "同一個令牌不可以用第二次");
  assert.equal(policy.check(request("staff", "orders", "refund"), policy.approve(request("staff", "orders", "refund"))).reason, "not_granted", "核准不可以取代授權");
});

test("3. 核准的是這一個請求，而且會過期", () => {
  const { policy, clock } = setup();
  const token = policy.approve(REFUND);
  assert.equal(policy.check({ ...REFUND, args: { orderId: "A2", amount: 80000 } }, token).allowed, false, "金額改了，核准就不算數");
  assert.equal(policy.check({ ...REFUND, args: { ...REFUND.args, note: "多的" } }, token).allowed, false);
  clock.now = 1099;
  assert.equal(policy.check(REFUND, token).allowed, true, "檢查失敗不算用掉，而且還沒過期");
  const late = policy.approve(REFUND);
  clock.now = 1199;
  assert.equal(policy.check(REFUND, late).allowed, false, "剛好到期限，就已經失效");
});

test("4. 每次檢查都有紀錄，外面改不動", () => {
  const { policy, config } = setup();
  const mine = structuredClone(REFUND);
  const token = policy.approve(mine);
  mine.args.amount = 80000;
  assert.equal(policy.check(mine, token).allowed, false, "核准之後，不可以再改內容");
  policy.check(REFUND, token);
  const log = policy.audit();
  assert.deepEqual(log.map((e) => [e.role, e.reason, e.args.amount]), [["lead", "needs_approval", 80000], ["lead", "ok", 800]], "被拒絕的也要記");
  assert.ok(!JSON.stringify(log).includes(token), "令牌不可以寫進紀錄");
  mine.args.amount = 1;
  log[0]!.args.amount = 2;
  assert.equal(policy.audit()[0]!.args.amount, 80000, "紀錄不可以被外面修改");
  config.grants.staff!.push("orders.refund");
  config.highRisk.length = 0;
  config.allowedTools.shell = ["run"];
  assert.deepEqual([request("staff", "orders", "refund"), REFUND, request("lead", "shell", "run")].map((r) => policy.check(r).reason), ["not_granted", "needs_approval", "unknown_action"], "建立之後，設定不可以被外面修改");
});

test("5. 連結只允許 http 與 https，文字都要跳脫", () => {
  assert.equal(renderLink("查看", "https://shop.example/a?x=1&y=2"), '<a href="https://shop.example/a?x=1&amp;y=2" rel="noopener noreferrer">查看</a>');
  assert.equal(renderLink("查看", "HTTP://shop.example"), '<a href="http://shop.example/" rel="noopener noreferrer">查看</a>');
  const blocked = [
    "javascript:x", "JaVaScRiPt:x", " javascript:x", "java\nscript:x", "java\tscript:x", "\u0001javascript:x", "data:text/html,x", "vbscript:x", "file:///a",
    "//other.example", "/orders", "", "https:shop.example", "https://a:b@shop.example", "https://shop.example@other.example", "ht\ntps://shop.example", " https://shop.example", "https://shop.example/a b", "https://shop.example/a\nb", "https://",
  ];
  for (const url of blocked) assert.equal(renderLink("查看", url), "查看", `不可以變成連結：${JSON.stringify(url)}`);
  assert.equal(renderLink(`<b>&"'`, "x"), "&lt;b&gt;&amp;&quot;&#39;", "五種符號都要跳脫，而且只換一次");
  assert.equal(renderLink("<i>", `https://shop.example/'"<`), '<a href="https://shop.example/&#39;%22%3C" rel="noopener noreferrer">&lt;i&gt;</a>', "網址裡的引號也要跳脫");
});

test("6. 值放進參數，欄位來自允許清單", () => {
  assert.deepEqual(queryFromModel('{"filters":[{"field":"total","op":"gt","value":100}],"orderBy":"created"}', "c1", 200), {
    sql: "SELECT id FROM orders WHERE customer_id = ? AND total_amount > ? ORDER BY created_at LIMIT 50", params: ["c1", 100],
  });
  assert.deepEqual(queryFromModel('{"filters":[]}', "c1", 200), { sql: "SELECT id FROM orders WHERE customer_id = ? LIMIT 50", params: ["c1"] }, "沒有條件時，也只能查自己的訂單");
  const value = "lost' OR 'a'='a";
  const { sql, params } = queryFromModel(JSON.stringify({ filters: [{ field: "status", op: "eq", value }, { field: "total", op: "lt", value: 0 }] }), "c1", 200);
  assert.equal(sql, "SELECT id FROM orders WHERE customer_id = ? AND status = ? AND total_amount < ? LIMIT 50", "值不可以出現在 SQL 裡");
  assert.deepEqual(params, ["c1", value, 0]);
});

test("7. 不合格的模型輸出要拒絕", () => {
  const filter = { field: "status", op: "eq", value: "lost" };
  const bad: [string, unknown][] = [
    ["不在清單的欄位", { filters: [{ ...filter, field: "password" }] }], ["欄位夾帶 SQL", { filters: [{ ...filter, field: "status = status OR status" }] }],
    ["欄位是內建名稱", { filters: [{ ...filter, field: "constructor" }] }], ["不在清單的運算子", { filters: [{ ...filter, op: "OR" }] }], ["運算子是內建名稱", { filters: [{ ...filter, op: "toString" }] }],
    ["orderBy 不在清單", { filters: [], orderBy: "id; x" }], ["orderBy 是 null", { filters: [], orderBy: null }],
    ["多出來的欄位", { filters: [], customerId: "c2" }], ["filter 多出來的欄位", { filters: [{ ...filter, or: true }] }],
    ["value 是物件", { filters: [{ ...filter, value: { a: 1 } }] }], ["value 是 null", { filters: [{ ...filter, value: null }] }], ["沒有 value", { filters: [{ field: "status", op: "eq" }] }],
    ["沒有 filters", {}], ["filters 不是陣列", { filters: "" }], ["filter 是 null", { filters: [null] }], ["陣列", []], ["null", null],
  ];
  for (const [name, value] of bad) rejects(() => queryFromModel(JSON.stringify(value), "c1", 500), `應該拒絕：${name}`);
  rejects(() => queryFromModel('{"filters":[{"field":"total","op":"gt","value":1e999}]}', "c1", 500), "應該拒絕：無限大的數字");
  rejects(() => queryFromModel("SELECT 1", "c1", 500), "應該拒絕：不是 JSON");
  rejects(() => queryFromModel('{"filters":[]}', " ", 500), "應該拒絕：空白的 customerId");
  const text = '{"filters":[]}';
  assert.ok(queryFromModel(text, "c1", text.length), "剛好等於上限可以接受");
  rejects(() => queryFromModel(text, "c1", text.length - 1), "應該拒絕：太長的內容");
});
