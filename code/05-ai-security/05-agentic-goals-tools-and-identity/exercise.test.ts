import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import { open, seal, type Call, type Grant, type Scope } from "./exercise.ts";

const { createAuthority }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const USER: Scope = { tenantId: "acme", actions: ["orders.read", "orders.refund", "orders.delete"], resources: ["A1", "A2"], maxAmount: 5000, maxCalls: 100, expiresAt: 99_999 };
const GRANT: Grant = { agentId: "refund-agent", goalId: "ticket-1", tenantId: "acme", actions: ["orders.read", "orders.refund"], resources: ["A2"], maxAmount: 800, maxCalls: 3, expiresAt: 1500 };
const CALL: Call = { agentId: "refund-agent", goalId: "ticket-1", tenantId: "acme", action: "orders.refund", resource: "A2", amount: 800 };

const setup = () => {
  const clock = { now: 1000 };
  let n = 0;
  return { clock, authority: createAuthority({ secret: "demo-secret", maxTtlMs: 1000, now: () => clock.now, newId: () => `t${++n}` }) };
};
const show = (value: unknown) => inspect(value, { breakLength: Infinity });
const rejects = (run: () => unknown, message: string) => assert.throws(run, /^(?!Error: TODO)/, message);
const refused = (reason: string) => ({ allowed: false, reason });

test("1. 只能做權杖寫的事", () => {
  const { authority } = setup();
  const token = authority.issue(USER, GRANT);
  const cases: [Partial<Call>, string][] = [
    [{ agentId: "other-agent" }, "wrong_agent"], [{ goalId: "ticket-2" }, "wrong_goal"], [{ tenantId: "globex" }, "wrong_tenant"],
    [{ action: "orders.delete" }, "action"], [{ action: "Orders.Refund" }, "action"], [{ action: "orders" }, "action"],
    [{ resource: "A1" }, "resource"], [{ resource: "A" }, "resource"], [{ amount: 801 }, "amount"],
    [{ agentId: "other-agent", tenantId: "globex", amount: 801 }, "wrong_agent"],
  ];
  for (const [change, reason] of cases) assert.deepEqual(authority.check(token, { ...CALL, ...change }), refused(reason), `要拒絕：${show(change)}`);
  assert.deepEqual(authority.check(token, CALL), { allowed: true }, "金額剛好等於上限可以，而且被拒絕的不算次數");
});

test("2. 缺少資料就拒絕", () => {
  const { authority } = setup();
  const token = authority.issue(USER, GRANT);
  for (const change of [{ tenantId: undefined }, { tenantId: " " }, { agentId: "" }, { goalId: undefined }, { action: undefined }, { resource: undefined }, { amount: undefined }, { amount: NaN }, { amount: -1 }, { amount: 0.5 }, { amount: "800" }]) {
    assert.deepEqual(authority.check(token, { ...CALL, ...change } as unknown as Call), refused("invalid_call"), `缺少或不合法：${show(change)}`);
  }
});

test("3. 改過的權杖、過期與撤銷", () => {
  const { authority, clock } = setup();
  const token = authority.issue(USER, GRANT);
  const claims = open(token, "demo-secret") as object;
  const forged = `${seal({ ...claims, maxAmount: 99_999 }, "猜的密鑰").split(".")[0]}.${token.split(".")[1]}`;
  for (const bad of [forged, seal(claims, "猜的密鑰"), "", "abc", `${token}.x`]) {
    assert.deepEqual(authority.check(bad, CALL), refused("invalid_token"), "內容改過，簽章就不對");
  }
  rejects(() => authority.revoke("abc"), "撤銷無效的權杖，要讓人知道沒有成功");
  clock.now = 1499;
  assert.deepEqual(authority.check(token, CALL), { allowed: true });
  clock.now = 1500;
  assert.deepEqual(authority.check(token, CALL), refused("expired"), "剛好到期，就已經失效");
  clock.now = 1000;
  authority.revoke(token);
  assert.deepEqual(authority.check(token, CALL), refused("revoked"));
});

test("4. 次數用完就停", () => {
  const { authority } = setup();
  const token = authority.issue(USER, GRANT);
  authority.check(token, { ...CALL, amount: 9000 });
  for (let i = 1; i <= 3; i++) assert.deepEqual(authority.check(token, CALL), { allowed: true }, `第 ${i} 次還在上限內`);
  assert.deepEqual(authority.check(token, CALL), refused("call_limit"), "第 4 次要拒絕");
  assert.deepEqual(authority.check(authority.issue(USER, GRANT), CALL), { allowed: true }, "每張權杖分開計算");
});

test("5. 不可以交出自己沒有的權限", () => {
  const { authority } = setup();
  const cases: Partial<Grant>[] = [
    { tenantId: "globex" }, { actions: ["orders.read", "users.delete"] }, { resources: ["A2", "A9"] }, { maxAmount: 5001 }, { maxCalls: 101 },
  ];
  for (const change of cases) rejects(() => authority.issue(USER, { ...GRANT, ...change }), `超過使用者的權限：${show(change)}`);
  rejects(() => authority.issue({ ...USER, expiresAt: 1499 }, GRANT), "不可以比使用者的登入活得更久");
  assert.doesNotThrow(() => authority.issue({ ...USER, expiresAt: 1500, maxAmount: 800, maxCalls: 3 }, GRANT), "剛好相同可以");
  const invalid: Partial<Record<keyof Grant, unknown>>[] = [
    { agentId: " " }, { goalId: "" }, { tenantId: undefined }, { actions: [] }, { actions: undefined }, { actions: ["*"] }, { actions: ["orders.*"] }, { actions: [" "] }, { resources: [] }, { resources: ["*"] },
    { maxAmount: NaN }, { maxAmount: -1 }, { maxCalls: 0 }, { maxCalls: 1.5 }, { maxCalls: Infinity }, { expiresAt: 1000 }, { expiresAt: 2001 }, { expiresAt: NaN }, { expiresAt: 1200.5 }, { expiresAt: undefined },
  ];
  // 使用者自己就有萬用字元時，也不可以原封不動交給 agent
  const admin: Scope = { ...USER, actions: ["*", "orders.*", " ", ...USER.actions], resources: ["*", "A2"], maxCalls: Infinity };
  for (const change of invalid) rejects(() => authority.issue(admin, { ...GRANT, ...change } as Grant), `不合法的權限：${show(change)}`);
  assert.doesNotThrow(() => authority.issue(USER, { ...GRANT, expiresAt: 2000 }), "剛好等於最長時間可以");
});

test("6. 再委派只會變小，不會變大", () => {
  const { authority, clock } = setup();
  const parent = authority.issue(USER, GRANT);
  const child: Grant = { ...GRANT, agentId: "lookup-agent", actions: ["orders.read"], maxAmount: 0, maxCalls: 3 };
  // 使用者有這些權限，但手上的權杖沒有
  for (const change of [{ actions: ["orders.delete"] }, { resources: ["A1"] }, { maxAmount: 801 }, { maxCalls: 4 }, { expiresAt: 1501 }, { tenantId: "globex" }, { goalId: "ticket-2" }]) {
    rejects(() => authority.delegate(parent, { ...child, ...change }), `不可以放大：${show(change)}`);
  }
  const token = authority.delegate(parent, child);
  const read: Call = { ...CALL, agentId: "lookup-agent", action: "orders.read", amount: 0 };
  assert.deepEqual(authority.check(token, read), { allowed: true });
  assert.deepEqual(authority.check(token, { ...read, action: "orders.refund" }), refused("action"));
  assert.deepEqual(authority.check(parent, CALL), { allowed: true });
  assert.deepEqual(authority.check(authority.delegate(parent, child), read), { allowed: true });
  assert.deepEqual(authority.check(token, read), refused("call_limit"), "下游用掉的次數，也要算在上游");
  assert.deepEqual(authority.check(parent, CALL), refused("call_limit"), "多開幾張權杖，不可以得到更多次數");
  clock.now = 1500;
  rejects(() => authority.delegate(parent, { ...child, expiresAt: 1600 }), "過期的權杖不可以再委派");
});

test("7. 撤銷上游，下游一起失效", () => {
  const { authority } = setup();
  const parent = authority.issue(USER, GRANT);
  const child = authority.delegate(parent, { ...GRANT, agentId: "b" });
  const grandchild = authority.delegate(child, { ...GRANT, agentId: "c" });
  authority.revoke(child);
  assert.deepEqual(authority.check(parent, CALL), { allowed: true }, "撤銷下游，不影響上游");
  assert.deepEqual(authority.check(grandchild, { ...CALL, agentId: "c" }), refused("revoked"), "上游撤銷了，再下一層也要失效");
  rejects(() => authority.delegate(child, { ...GRANT, agentId: "d" }), "撤銷的權杖不可以再委派");
  rejects(() => authority.delegate(grandchild, { ...GRANT, agentId: "d" }), "上游撤銷了，就不可以再委派");
  rejects(() => authority.delegate("abc", GRANT), "無效的權杖不可以委派");
  const root = authority.issue(USER, GRANT);
  const second = authority.delegate(root, { ...GRANT, agentId: "b" });
  const third = authority.delegate(second, { ...GRANT, agentId: "c" });
  authority.revoke(root);
  assert.deepEqual(authority.check(third, { ...CALL, agentId: "c" }), refused("revoked"), "撤銷最上層，隔兩層也要失效");
});

test("8. 外面改不動", () => {
  const { authority } = setup();
  const grant = structuredClone(GRANT);
  const user = structuredClone(USER);
  const token = authority.issue(user, grant);
  assert.deepEqual([user, grant], [USER, GRANT], "不可以修改傳進來的物件");
  grant.actions.push("orders.delete");
  grant.maxAmount = 99_999;
  assert.deepEqual(authority.check(token, { ...CALL, action: "orders.delete" }), refused("action"));
  assert.deepEqual(authority.check(token, { ...CALL, amount: 900 }), refused("amount"));
  const call = Object.freeze({ ...CALL });
  assert.deepEqual(authority.check(token, call), { allowed: true });
});
