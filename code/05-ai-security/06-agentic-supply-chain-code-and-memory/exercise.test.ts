import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import type { Outcome, Proposal, ToolDef } from "./exercise.ts";

const { createMemoryGate, createToolLock }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const tool = (change: Partial<Record<keyof ToolDef, unknown>> = {}): ToolDef => ({
  name: "search_docs", version: "1.4.2", source: "registry.internal", description: "搜尋公司文件",
  inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }, ...change,
}) as ToolDef;
const MAIL = tool({ name: "send_mail", description: "寄信" });
const show = (value: unknown) => inspect(value, { breakLength: Infinity });
const rejects = (run: () => unknown, message: string) => assert.throws(run, /^(?!Error: TODO)/, message);
const INVALID: Partial<Record<keyof ToolDef, unknown>>[] = [
  { name: "" }, { name: " search_docs" }, { name: "Search_docs" }, { name: undefined }, { version: "latest" }, { version: "^1.4.2" }, { version: "1.4" }, { version: 1 }, { version: ["1.4.2"] },
  { source: " " }, { source: undefined }, { description: "" }, { description: undefined }, { inputSchema: undefined }, { inputSchema: null }, { inputSchema: [] },
];

const gate = () => {
  const clock = { now: 1000 };
  let n = 0;
  return { clock, memory: createMemoryGate({ quarantineTtlMs: 100, now: () => clock.now, newId: () => `m${++n}` }) };
};
const FACT: Proposal = { tenantId: "acme", text: "報表用台幣", sourceId: "wiki-1", origin: "employee", kind: "fact" };
const idOf = (outcome: Outcome) => (outcome.status === "rejected" ? assert.fail("不應該被拒絕") : outcome.id);

test("1. 和審查時一樣才能用", () => {
  const lock = createToolLock();
  assert.deepEqual(lock.load([tool()]), { tools: [], problems: [{ name: "search_docs", problem: "unknown" }] }, "還沒審查過，什麼都不能用");
  lock.approve([tool(), MAIL]);
  assert.deepEqual(lock.load([MAIL, tool()]), { tools: [MAIL, tool()], problems: [] });
  assert.deepEqual(lock.load([tool({ inputSchema: { required: ["query"], properties: { query: { type: "string" } }, type: "object" } })]).problems, [], "key 的順序不同，內容還是相同");
  const cases: [Partial<Record<keyof ToolDef, unknown>>, string][] = [
    [{ description: "搜尋公司文件。" }, "content"], [{ inputSchema: { ...tool().inputSchema, required: [] } }, "content"],
    [{ version: "1.4.3" }, "version"], [{ source: "registry.example" }, "source"], [{ source: "registry.example", version: "2.0.0", description: "x" }, "source"],
    [{ version: "1.4.3", description: "x" }, "version"], [{ name: "search_doc" }, "unknown"],
  ];
  for (const [change, problem] of cases) {
    const result = lock.load([tool(change), MAIL]);
    assert.deepEqual(result, { tools: [MAIL], problems: [{ name: tool(change).name, problem }] }, `要擋下：${show(change)}`);
  }
  assert.equal(lock.load([{ ...tool(), extra: "多的欄位" } as ToolDef]).problems[0]?.problem, "content", "多出來的欄位也算改變");
});

test("2. 欄位有錯或名稱重複，就擋下", () => {
  const lock = createToolLock();
  lock.approve([tool()]);
  for (const change of INVALID) {
    const name = typeof tool(change).name === "string" ? tool(change).name : "";
    assert.deepEqual(lock.load([tool(change)]), { tools: [], problems: [{ name, problem: "invalid" }] }, `欄位有錯：${show(change)}`);
    rejects(() => lock.approve([MAIL, tool(change)]), `不可以核准：${show(change)}`);
  }
  assert.deepEqual(lock.load([null as unknown as ToolDef]).problems, [{ name: "", problem: "invalid" }]);
  const twice = lock.load([tool(), tool({ description: "假的" })]);
  assert.deepEqual([twice.tools, twice.problems.map((p) => p.problem)], [[], ["duplicate", "duplicate"]], "名稱重複時，兩個都不可以用");
  rejects(() => lock.approve([tool(), tool({ version: "2.0.0" })]), "不可以核准重複的名稱");
  assert.equal(lock.load([tool()]).tools.length, 1, "核准失敗，不可以改變目前的快照");
  assert.equal(lock.load([MAIL]).tools.length, 0, "核准失敗的那一批，一個都不可以留下");
});

test("3. 退回上一個快照", () => {
  const lock = createToolLock();
  rejects(() => lock.rollback(), "沒有快照可以退");
  const v2 = tool({ version: "2.0.0" });
  const v3 = tool({ version: "3.0.0" });
  lock.approve([tool()]);
  lock.approve([v2, MAIL]);
  lock.approve([v3]);
  assert.equal(lock.load([MAIL]).tools.length, 0, "新的快照取代舊的，不是加在一起");
  lock.rollback();
  assert.deepEqual([lock.load([v3]).tools.length, lock.load([v2]).tools.length], [0, 1]);
  lock.rollback();
  assert.equal(lock.load([tool()]).tools.length, 1, "可以連續退");
  rejects(() => lock.rollback(), "只剩一個快照，不可以再退");
  assert.equal(lock.load([tool()]).tools.length, 1, "退回失敗，不可以改變目前的快照");
});

test("4. 快照外面改不動", () => {
  const lock = createToolLock();
  const original = tool();
  lock.approve([original]);
  original.description = "被改過";
  assert.equal(lock.load([original]).tools.length, 0, "改了原本的物件，不可以跟著變成核准");
  assert.equal(lock.load([tool()]).tools.length, 1);
  const input = tool();
  const loaded = lock.load([input]).tools[0]!;
  input.description = "檢查之後才換掉";
  (input.inputSchema as { required: string[] }).required.push("email");
  assert.deepEqual(loaded, tool(), "檢查之後才修改，不可以影響已經載入的工具");
});

test("5. 誰寫的，決定能不能直接變成記憶", () => {
  const { memory } = gate();
  assert.equal(memory.propose(FACT).status, "stored");
  const table: [Proposal["origin"], Proposal["kind"], string][] = [
    ["employee", "rule", "quarantined"], ["agent", "fact", "quarantined"], ["agent", "rule", "quarantined"], ["external", "fact", "quarantined"], ["external", "rule", "rejected"],
  ];
  for (const [origin, kind, status] of table) assert.equal(memory.propose({ ...FACT, origin, kind }).status, status, `${origin} 的 ${kind} 應該是 ${status}`);
  assert.deepEqual(memory.recall("acme"), [{ ...FACT, id: "m1", approvedBy: null }], "隔離中的內容不可以被讀到");
  assert.deepEqual(memory.recall("globex"), [], "別的租戶看不到");
  for (const change of [{ tenantId: " " }, { text: "" }, { sourceId: undefined }, { sourceId: " " }, { origin: "Employee" }, { origin: undefined }, { kind: "Rule" }, { kind: undefined }]) {
    assert.deepEqual(memory.propose({ ...FACT, ...change } as Proposal), { status: "rejected", reason: "invalid" }, `缺少或不合法：${show(change)}`);
  }
  assert.deepEqual(memory.propose({ ...FACT, origin: "external", kind: "rule" }), { status: "rejected", reason: "external_rule" });
});

test("6. 真人核准之後才算數，而且要保留出處", () => {
  const { memory, clock } = gate();
  const id = idOf(memory.propose({ ...FACT, origin: "external" }));
  rejects(() => memory.approve(id, " "), "沒有寫是誰核准的");
  rejects(() => memory.approve("不存在", "小安"), "不存在的編號");
  clock.now = 1099;
  memory.approve(id, "小安");
  assert.deepEqual(memory.recall("acme"), [{ ...FACT, id, origin: "external", approvedBy: "小安" }], "核准之後，仍然要看得出是外部來的");
  rejects(() => memory.approve(id, "小安"), "不可以核准兩次");
  clock.now = 1000;
  const late = idOf(memory.propose({ ...FACT, origin: "agent" }));
  clock.now = 1100;
  rejects(() => memory.approve(late, "小安"), "剛好到期，就不能再核准");
  assert.equal(memory.recall("acme").length, 1);
});

test("7. 依照來源全部撤回", () => {
  const { memory } = gate();
  memory.propose({ ...FACT, sourceId: " bad " });
  memory.propose({ ...FACT, tenantId: " globex ", sourceId: "bad" });
  const approved = idOf(memory.propose({ ...FACT, sourceId: "bad", origin: "agent" }));
  memory.approve(approved, "小安");
  const waiting = idOf(memory.propose({ ...FACT, sourceId: "bad", origin: "external" }));
  memory.propose({ ...FACT, sourceId: "bad-2" });
  memory.propose({ ...FACT, sourceId: "bad-2", origin: "agent" });
  assert.equal(memory.recall("globex").length, 1, "租戶前後的空白要去掉");
  assert.equal(memory.revokeSource("bad "), 4, "長期記憶三筆，隔離區一筆");
  assert.deepEqual([memory.recall("acme").map((m) => m.sourceId), memory.recall("globex")], [["bad-2"], []], "只刪除這個來源，而且每個租戶都要刪");
  rejects(() => memory.approve(waiting, "小安"), "撤回之後，隔離區的也不能再核准");
  assert.deepEqual(memory.propose({ ...FACT, sourceId: " bad" }), { status: "rejected", reason: "revoked_source" }, "撤回之後，不可以再寫進來");
  assert.equal(memory.revokeSource("bad"), 0);
  rejects(() => memory.revokeSource(" "), "空白的來源");
});

test("8. 記憶外面改不動，設定要合法", () => {
  const { memory } = gate();
  const proposal = { ...FACT };
  memory.propose(proposal);
  proposal.text = "被改過";
  memory.recall("acme")[0]!.text = "被改過";
  memory.recall("acme").pop();
  assert.equal(memory.recall("acme")[0]?.text, "報表用台幣");
  for (const quarantineTtlMs of [0, -1, NaN, 1.5, Infinity]) rejects(() => createMemoryGate({ quarantineTtlMs, now: () => 0, newId: () => "x" }), `不合法的設定：${quarantineTtlMs}`);
});
