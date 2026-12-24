import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import type { Approval, BudgetConfig, Manifest, Ticket } from "./exercise.ts";

const { createBudget, createReviewer }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const approval = (): Approval => ({ version: "1.4.2", source: "registry.example", sha256: hash("內容"), scopes: ["weather.read", "city.read"] });
const GOOD: Manifest = { name: "weather", version: "1.4.2", source: "registry.example", content: "內容", scopes: ["weather.read"] };
const rejects = (run: () => unknown, message: string) => assert.throws(run, /^Error: (?!TODO)/, message);

test("1. 供應鏈：每一項都要和核准的相同", () => {
  const review = createReviewer({ weather: approval() });
  assert.deepEqual(review(GOOD), []);
  assert.deepEqual(review({ ...GOOD, scopes: [] }), [], "不需要權限是正常的");
  const cases: [string, Partial<Manifest>, string[]][] = [
    ["名字很像", { name: "weathor" }, ["not_approved"]], ["大小寫不同", { name: "Weather" }, ["not_approved"]], ["內建名稱", { name: "constructor" }, ["not_approved"]],
    ["來源不同", { source: "registry.example.evil.example" }, ["source"]], ["較新的版本", { version: "1.4.3" }, ["version"]],
    ["內容被換掉", { content: "內容 " }, ["hash"]], ["內容被換掉，但宣稱正確的雜湊", { content: "別的", sha256: hash("內容") }, ["hash"]],
    ["沒有宣告權限", { scopes: undefined }, ["scopes_missing"]], ["多要一個權限", { scopes: ["weather.read", "email.send"] }, ["scopes_excessive"]], ["萬用字元", { scopes: ["*"] }, ["scopes_excessive"]],
    ["全部都不對", { source: "x", version: "2.0.0", content: "x", scopes: ["x"] }, ["source", "version", "hash", "scopes_excessive"]],
  ];
  for (const [name, change, problems] of cases) assert.deepEqual(review({ ...GOOD, ...change }), problems, `審查結果不對：${name}`);
});

test("2. 供應鏈：核准清單本身也要固定", () => {
  for (const version of ["latest", "^1.4.2", "~1.4.2", "1.x", "*", "1.4", "", "1.4.2 || 2.0.0"]) rejects(() => createReviewer({ w: { ...approval(), version } }), `沒有擋下不固定的版本：${version}`);
  for (const sha256 of ["", "*", hash("x").slice(1), `${hash("x")}0`]) rejects(() => createReviewer({ w: { ...approval(), sha256 } }), `沒有擋下錯誤的雜湊：${sha256}`);
  rejects(() => createReviewer({ w: { ...approval(), source: " " } }), "沒有擋下空白的來源");
  const approvals = { weather: approval() };
  const review = createReviewer(approvals);
  approvals.weather.scopes.push("email.send");
  approvals.weather.version = "9.9.9";
  assert.deepEqual(review({ ...GOOD, scopes: ["email.send"] }), ["scopes_excessive"], "建立之後，核准清單不可以被外面修改");
});

const setup = (more: Partial<BudgetConfig> = {}) => {
  const clock = { now: 0 };
  const config: BudgetConfig = {
    requestsPerWindow: 100, windowMs: 1000, maxInputTokens: 50, maxOutputTokens: 100, tenantBudget: 10_000, globalBudget: 100_000,
    failureThreshold: 3, cooldownMs: 500, now: () => clock.now, ...more,
  };
  const budget = createBudget(config);
  /** 預留並立刻結算，回傳通過或拒絕的原因。 */
  const call = (ok: boolean, tenant = "甲") => {
    const ticket = budget.reserve(tenant, 10, 10);
    if (!ticket.ok) return ticket.reason;
    budget.settle(ticket.id, { ok, outputTokens: 5 });
    return "通過";
  };
  return { budget, clock, config, call };
};
const reasonOf = (ticket: Ticket) => (ticket.ok ? "通過" : ticket.reason);
const idOf = (ticket: Ticket) => { assert.ok(ticket.ok, `應該通過，卻是 ${reasonOf(ticket)}`); return ticket.id; };

test("3. 不合理的數字，以及單次上限", () => {
  const { budget, config } = setup();
  for (const n of [0, -1, 1.5, NaN, Infinity]) {
    assert.equal(reasonOf(budget.reserve("甲", n, 10)), "invalid", `沒有擋下 inputTokens = ${n}`);
    assert.equal(reasonOf(budget.reserve("甲", 10, n)), "invalid", `沒有擋下 maxOutput = ${n}`);
    for (const key of ["requestsPerWindow", "windowMs", "maxInputTokens", "maxOutputTokens", "tenantBudget", "globalBudget", "failureThreshold", "cooldownMs"]) {
      rejects(() => createBudget({ ...config, [key]: n }), `沒有擋下設定 ${key} = ${n}`);
    }
  }
  assert.equal(reasonOf(budget.reserve(" ", 10, 10)), "invalid");
  assert.equal(reasonOf(budget.reserve("甲", 51, 10)), "too_large");
  assert.equal(reasonOf(budget.reserve("甲", 10, 101)), "too_large");
  assert.deepEqual(budget.usage("甲"), { used: 0, reserved: 0 }, "被拒絕的不佔額度");
  assert.equal(reasonOf(budget.reserve("甲", 50, 100)), "通過", "剛好等於單次上限可以通過");
});

test("4. 速率限制的時間邊界", () => {
  const { budget, clock } = setup({ requestsPerWindow: 2 });
  const at = (time: number, tenant = "甲") => { clock.now = time; return reasonOf(budget.reserve(tenant, 1, 1)); };
  assert.deepEqual([at(0), at(400), at(999)], ["通過", "通過", "rate_limited"], "視窗內只能通過 2 次");
  assert.equal(at(999, "乙"), "通過", "每個租戶分開計算");
  assert.equal(at(1000), "通過", "剛好滿 windowMs 的那一次不算，被拒絕的也不算");
  assert.deepEqual([at(1399), at(1400)], ["rate_limited", "通過"]);
});

test("5. 預算先預留再結算，不可以超支", () => {
  const { budget } = setup({ tenantBudget: 100, globalBudget: 150 });
  const first = idOf(budget.reserve("甲", 10, 50));
  assert.deepEqual(budget.usage("甲"), { used: 0, reserved: 60 });
  assert.equal(reasonOf(budget.reserve("甲", 10, 31)), "tenant_budget", "還沒結算的也要算進去");
  const second = idOf(budget.reserve("甲", 10, 30));
  budget.settle(first, { ok: true, outputTokens: 5 });
  budget.settle(second, { ok: false, outputTokens: 0 });
  assert.deepEqual(budget.usage("甲"), { used: 25, reserved: 0 }, "結算後要退還沒用到的，失敗的輸入也要算");

  idOf(budget.reserve("乙", 10, 90));
  assert.equal(reasonOf(budget.reserve("甲", 10, 16)), "global_budget", "全部租戶加起來也有上限");
  assert.equal(reasonOf(budget.reserve("甲", 10, 15)), "通過", "剛好用完可以通過");
  assert.deepEqual(budget.usage("沒看過"), { used: 0, reserved: 0 });
});

test("6. 連續失敗就熔斷，冷卻後試一次", () => {
  const { budget, clock, call } = setup();
  assert.deepEqual([call(false), call(false), call(true), call(false), call(false)], Array(5).fill("通過"));
  assert.equal(call(false), "通過", "中間成功過，要重新計算");
  assert.equal(call(true), "circuit_open", "連續失敗 3 次就要熔斷");
  assert.equal(call(true, "乙"), "通過", "不可以影響別的租戶");
  clock.now = 499;
  assert.equal(call(true), "circuit_open", "冷卻時間還沒到");
  clock.now = 500;
  const trial = idOf(budget.reserve("甲", 10, 10));
  assert.equal(call(true), "circuit_open", "試的那一次還沒結束，其他的不可以進來");
  budget.settle(trial, { ok: false, outputTokens: 0 });
  clock.now = 999;
  assert.equal(call(true), "circuit_open", "試了又失敗，要重新冷卻");
  clock.now = 1000;
  assert.deepEqual([call(true), call(false), call(false), call(true)], Array(4).fill("通過"), "試成功就恢復正常，失敗次數歸零");
});

test("7. 熔斷前送出的請求，不影響熔斷狀態", () => {
  const { budget, clock, call } = setup();
  const late = [1, 2, 3].map(() => idOf(budget.reserve("甲", 10, 10)));
  call(false); call(false); call(false);
  clock.now = 100;
  budget.settle(late[0]!, { ok: true, outputTokens: 5 });
  assert.equal(call(true), "circuit_open", "遲到的成功不可以解除熔斷");
  budget.settle(late[1]!, { ok: false, outputTokens: 5 });
  clock.now = 500;
  assert.equal(call(true), "通過", "遲到的失敗不可以延長冷卻");
  assert.deepEqual([call(false), call(false)], ["通過", "通過"]);
  budget.settle(late[2]!, { ok: false, outputTokens: 5 });
  assert.equal(call(true), "通過", "恢復之後才結算的舊請求，也不算失敗");
  assert.deepEqual(budget.usage("甲"), { used: 150, reserved: 0 }, "用量還是要算");
});

test("8. 結算要檢查，外面改不動", () => {
  const { budget, config } = setup({ tenantBudget: 100 });
  const id = idOf(budget.reserve("甲", 10, 20));
  for (const outputTokens of [-1, 21, 1.5, NaN]) rejects(() => budget.settle(id, { ok: true, outputTokens }), `沒有擋下 outputTokens = ${outputTokens}`);
  assert.deepEqual(budget.usage("甲"), { used: 0, reserved: 30 }, "結算失敗時，狀態不可以改變");
  budget.settle(id, { ok: true, outputTokens: 20 });
  rejects(() => budget.settle(id, { ok: true, outputTokens: 0 }), "同一筆不可以結算兩次");
  rejects(() => budget.settle(999, { ok: true, outputTokens: 0 }), "沒有這筆預留");
  config.tenantBudget = 1_000_000;
  budget.usage("甲").used = -1_000_000;
  assert.equal(reasonOf(budget.reserve("甲", 50, 30)), "tenant_budget", "設定與用量不可以被外面修改");
});
