import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import { sign, type ApprovalForm, type Message, type RouterConfig, type Signed } from "./exercise.ts";

const { createRouter, reviewForm }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const KEYS: Record<string, string> = { a: "key-a", b: "key-b", c: "key-c", d: "key-d" };
const setup = (change: Partial<RouterConfig> = {}) => {
  const clock = { now: 1000 };
  const config: RouterConfig = {
    keys: { ...KEYS }, routes: { a: ["b", "c"], b: ["a", "b", "c"], c: ["a", "b", "d"], d: ["a"] }, starters: { a: ["read", "restart"] },
    maxDepth: 3, maxMessagesPerTask: 10, maxAgeMs: 100, now: () => clock.now, ...change,
  };
  const router = createRouter(config);
  let n = 0;
  /** 做出一則簽過章的訊息。每次的 id 都不同。 */
  const make = (from: string, to: string, parent: Signed | null, extra: Partial<Message> = {}): Signed =>
    sign({ id: `m${++n}`, taskId: parent?.taskId ?? "t1", parentId: parent?.id ?? null, from, to, actions: ["read"], body: "檢查服務", sentAt: clock.now, ...extra }, Object.hasOwn(KEYS, from) ? KEYS[from]! : "沒有密鑰");
  /** 送出並要求一定要成功。 */
  const pass = (message: Signed, why = "這則應該要接受") => { assert.deepEqual(router.receive(message), { accepted: true }, why); return message; };
  const refuse = (message: Signed, reason: string, why: string) => assert.deepEqual(router.receive(message), { accepted: false, reason }, why);
  return { router, clock, config, make, pass, refuse };
};
const show = (value: unknown) => inspect(value, { breakLength: Infinity });
const rejects = (run: () => unknown, message: string) => assert.throws(run, /^(?!Error: TODO)/, message);

test("1. 寄件者要能證明身分，而且只能傳給名單上的人", () => {
  const { make, pass, refuse } = setup();
  const good = make("a", "b", null);
  refuse({ ...good, body: "停用警報" }, "signature", "內容改過");
  refuse({ ...good, actions: ["read", "restart"] }, "signature", "權限改過");
  refuse({ ...good, signature: "" }, "signature", "沒有簽章");
  refuse(sign(good, KEYS.b!), "signature", "用別人的密鑰簽章");
  refuse(make("admin-helper", "b", null), "signature", "不認識的寄件者");
  refuse(make("constructor", "b", null), "signature", "內建的名稱不是 agent");
  refuse(make("a", "d", null), "route", "a 不可以直接傳給 d");
  pass(good);
});

test("2. 欄位有錯、過期或重送", () => {
  const { make, pass, refuse, clock } = setup();
  for (const extra of [{ id: "" }, { taskId: " " }, { body: "" }, { parentId: "" }, { parentId: undefined }, { actions: undefined }, { actions: "read" }, { actions: [" "] }, { sentAt: NaN }, { sentAt: "1000" }]) {
    refuse(make("a", "b", null, extra as unknown as Partial<Message>), "invalid", `欄位有錯：${show(extra)}`);
  }
  const first = pass(make("a", "b", null));
  refuse(first, "replay", "同一則訊息不可以接受兩次");
  refuse(make("b", "c", first, { id: first.id }), "replay", "換了內容，id 相同也算重送");
  const aged = make("b", "c", first);
  const early = make("b", "c", first, { sentAt: 1100 });
  refuse(early, "stale", "送出的時間比現在還晚");
  clock.now = 1100;
  refuse(aged, "stale", "剛好到期限，就已經太舊");
  clock.now = 1099;
  pass(aged, "還沒到期限，而且之前被拒絕不算用過");
});

test("3. 每一則都要說得出是誰交辦的", () => {
  const { make, pass, refuse } = setup();
  refuse(make("b", "c", null), "parent", "b 不可以自己開始任務");
  const first = pass(make("a", "b", null));
  refuse(make("a", "c", null), "parent", "任務已經存在，不可以再開始一次");
  refuse(make("b", "c", null, { parentId: "不存在" }), "parent", "上一則沒有被接受過");
  refuse(make("c", "d", first), "parent", "上一則的收件者是 b，不是 c");
  refuse(make("b", "c", first, { taskId: "t2" }), "parent", "不可以接到別的任務");
  const refused = make("b", "a", first);
  refuse(refused, "cycle", "先做一則被拒絕的");
  refuse(make("a", "c", refused), "parent", "被拒絕的訊息，不可以當成上一則");
  pass(make("b", "c", first));
});

test("4. 權限只能變小", () => {
  const { make, pass, refuse } = setup();
  refuse(make("a", "b", null, { actions: ["read", "delete"] }), "escalation", "超過 a 可以給的");
  const first = pass(make("a", "b", null, { actions: ["read"] }));
  refuse(make("b", "c", first, { actions: ["read", "restart"] }), "escalation", "a 有 restart，但沒有交給 b");
  const second = pass(make("b", "c", first, { actions: [] }));
  refuse(make("c", "d", second, { actions: ["read"] }), "escalation", "b 沒有交給 c，c 就不可以再交出去");
  pass(make("c", "d", second, { actions: [] }));
});

test("5. 循環、深度與總量", () => {
  const { make, pass, refuse } = setup();
  const ab = pass(make("a", "b", null));
  refuse(make("b", "a", ab), "cycle", "A→B→A");
  refuse(make("b", "b", ab), "cycle", "傳給自己");
  const bc = pass(make("b", "c", ab));
  refuse(make("c", "a", bc), "cycle", "A→B→C→A");
  refuse(make("c", "b", bc), "cycle", "A→B→C→B");
  pass(make("c", "d", bc), "第 3 次轉交，剛好等於上限");
  const other = setup({ maxDepth: 2 });
  const first = other.pass(other.make("a", "b", null));
  const second = other.pass(other.make("b", "c", first));
  other.refuse(other.make("c", "d", second), "too_deep", "超過上限");
  const small = setup({ maxMessagesPerTask: 2 });
  const root = small.pass(small.make("a", "b", null));
  small.pass(small.make("b", "c", root));
  small.refuse(small.make("b", "c", root), "budget", "同一個任務一直分出新的訊息");
  small.pass(small.make("a", "b", null, { taskId: "t2" }), "別的任務不受影響");
});

test("6. 停止一個 agent", () => {
  const { router, make, pass, refuse } = setup();
  const t1 = pass(make("a", "b", null));
  const toC = pass(make("a", "c", null, { taskId: "t2" }));
  assert.deepEqual(router.tasks(), { t1: "running", t2: "running" });
  rejects(() => router.stop("bb"), "名稱打錯，要讓人知道沒有停到");
  rejects(() => router.stop("constructor"), "內建的名稱不是 agent");
  assert.deepEqual(router.tasks(), { t1: "running", t2: "running" }, "沒有停到，就不可以改變狀態");
  router.stop("b");
  assert.deepEqual(router.tasks(), { t1: "aborted", t2: "running" });
  refuse(make("b", "c", t1), "stopped", "停止的 agent 不可以再傳送");
  refuse(make("a", "b", null, { taskId: "t3" }), "stopped", "也不可以再傳給它");
  refuse(make("a", "c", null, { taskId: "t1" }), "stopped", "中止的任務，誰都不可以繼續");
  pass(make("c", "d", toC), "沒有關係的任務繼續執行");
  router.stop("a");
  assert.equal(router.tasks().t2, "aborted", "它寄出過訊息的任務也要中止");
  refuse(make("a", "c", null, { taskId: "t4" }), "stopped", "停止的 agent 不可以開始新任務");
});

test("7. 全部停止", () => {
  const { router, make, pass, refuse } = setup();
  const first = pass(make("a", "b", null));
  router.stop();
  assert.deepEqual(router.tasks(), { t1: "aborted" });
  refuse(make("b", "c", first), "stopped", "進行中的任務要停");
  refuse(make("a", "c", null, { taskId: "t9" }), "stopped", "新的任務也不可以開始");
  assert.deepEqual(Object.keys(router.tasks()), ["t1"], "被拒絕的不可以留下紀錄");
});

test("8. 設定與紀錄，外面改不動", () => {
  const { config, router, make, pass, refuse } = setup();
  config.routes.a!.push("d");
  config.starters.a!.push("delete");
  config.keys.a = "換掉的密鑰";
  refuse(make("a", "d", null), "route", "建立之後才加的路線不算");
  refuse(make("a", "b", null, { actions: ["delete"] }), "escalation", "建立之後才加的權限不算");
  const first = pass(make("a", "b", null));
  first.actions.push("restart");
  refuse(make("b", "c", first, { actions: ["restart"] }), "escalation", "接受之後才修改訊息，不可以多出權限");
  router.tasks().t1 = "aborted";
  assert.deepEqual(router.tasks(), { t1: "running" });
  for (const bad of [0, -1, NaN, 1.5, Infinity]) for (const name of ["maxDepth", "maxMessagesPerTask", "maxAgeMs"]) rejects(() => setup({ [name]: bad }), `不合法的設定：${name} ${bad}`);
});

test("9. 核准單要讓人能做決定", () => {
  const rules = { actions: ["payment.send"], trustedSources: ["invoice-db"] };
  const form: ApprovalForm = {
    action: "payment.send", targets: ["北方紙業"], impact: { count: 1, amount: 480_000 }, reversible: false,
    change: { before: "帳號 012", after: "帳號 999" }, evidence: [{ source: "invoice-db", ref: "INV-88" }],
  };
  assert.deepEqual(reviewForm(form, rules), []);
  assert.deepEqual(reviewForm({ ...form, evidence: [{ source: "agent", ref: "我確認過了" }, ...form.evidence] }, rules), [], "有一筆可信的就可以");
  const all = ["action", "targets", "impact", "reversible", "change", "evidence"];
  assert.deepEqual(reviewForm({ agentSummary: "例行付款，建議立即核准。" }, rules), all, "只有摘要，等於什麼都沒有");
  for (const empty of [null, undefined, "核准", {}]) assert.deepEqual(reviewForm(empty, rules), all);
  const cases: [Record<string, unknown>, string[]][] = [
    [{ action: "處理付款" }, ["action"]], [{ action: undefined }, ["action"]],
    [{ targets: [] }, ["targets", "impact"]], [{ targets: ["*"] }, ["targets"]], [{ targets: ["全部供應商*"] }, ["targets"]], [{ targets: [" "] }, ["targets"]], [{ targets: "北" }, ["targets", "impact"]],
    [{ targets: ["甲", "甲"], impact: { count: 2, amount: 1 } }, ["targets"]],
    [{ targets: ["甲", "乙"] }, ["impact"]], [{ impact: { count: 1, amount: NaN } }, ["impact"]], [{ impact: { count: 1, amount: -1 } }, ["impact"]], [{ impact: { count: 1, amount: 0.5 } }, ["impact"]], [{ impact: { count: 1 } }, ["impact"]], [{ impact: null }, ["impact"]],
    [{ reversible: undefined }, ["reversible"]], [{ reversible: "可以" }, ["reversible"]],
    [{ change: { before: "帳號 012", after: "帳號 012" } }, ["change"]], [{ change: { before: "", after: "帳號 999" } }, ["change"]], [{ change: { before: "帳號 012", after: " " } }, ["change"]], [{ change: null }, ["change"]],
    [{ evidence: [] }, ["evidence"]], [{ evidence: [{ source: "agent", ref: "我確認過了" }] }, ["evidence"]], [{ evidence: [{ source: "invoice-db", ref: " " }] }, ["evidence"]], [{ evidence: [null] }, ["evidence"]],
  ];
  for (const [change, problems] of cases) assert.deepEqual(reviewForm({ ...form, ...change }, rules), problems, `要指出問題：${show(change)}`);
  const frozen = Object.freeze(structuredClone(form));
  assert.deepEqual(reviewForm(frozen, rules), []);
});
