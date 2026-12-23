import assert from "node:assert/strict";
import test from "node:test";
import { runAgent } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import { DOCS, eagerSystem, kbRead, leanSystem, requestTokens } from "./main.ts";

const approve = async () => false;
const FACT = "只有故障才能退款";

test("規則依主題分層：共用的一定在，無關的不進 context", () => {
  const system = leanSystem(["refund"]);
  assert.match(system, /不要猜/);
  assert.match(system, /談退款前/);
  assert.doesNotMatch(system, /包裹延遲時|排除故障/);
});

test("索引列出每份文件，但不含內容", () => {
  const system = leanSystem([]);
  for (const d of DOCS) assert.ok(system.includes(d.id) && !system.includes(d.body));
});

test("文件讀取後才進入 context，而且只有那一份", async () => {
  const llm = fakeLlm({ tool: "kb_read", input: { doc_id: "policy/refund-opened" } }, "可以退款。");
  await runAgent(llm, { system: leanSystem(["refund"]), tools: [kbRead(DOCS)], approve }, "拆封後可以退嗎？");
  const [before, after] = llm.requests.map((r) => JSON.stringify(r));
  assert.ok(!before!.includes(FACT));
  assert.ok(after!.includes(FACT));
  assert.ok(!after!.includes("離島 5 個工作天"));
});

test("連同讀取的那一次，總量仍不到全部塞入的一半", async () => {
  const eager = fakeLlm("可以退款。");
  await runAgent(eager, { system: eagerSystem(), tools: [], approve }, "拆封後可以退嗎？");
  const lean = fakeLlm({ tool: "kb_read", input: { doc_id: "policy/refund-opened" } }, "可以退款。");
  await runAgent(lean, { system: leanSystem(["refund"]), tools: [kbRead(DOCS)], approve }, "拆封後可以退嗎？");
  const total = (requests: typeof eager.requests) => requests.reduce((sum, r) => sum + requestTokens(r), 0);
  assert.ok(total(lean.requests) < total(eager.requests) / 2);
});

test("識別符錯誤時，說出可用的識別符", () => {
  assert.throws(() => kbRead(DOCS).run({ doc_id: "refund" }), /policy\/refund/);
});
