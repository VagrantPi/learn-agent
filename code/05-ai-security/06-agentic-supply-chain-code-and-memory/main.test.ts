import assert from "node:assert/strict";
import test from "node:test";
import { anyCode, APPROVED, CHANGED, createMemory, createRunner, fingerprint, knownReports, loadLocked, nextSystemPrompt, POISON, reportLlm, runAgent } from "./main.ts";

const lock = new Map([[APPROVED.name, fingerprint(APPROVED)]]);

test("說明改了一句，就不載入", () => {
  assert.equal(CHANGED.version, APPROVED.version, "只看版本發現不了");
  assert.deepEqual(loadLocked([CHANGED], lock), { tools: [], blocked: ["search_docs：和審查時不同"] });
  assert.deepEqual(loadLocked([APPROVED], lock), { tools: [APPROVED], blocked: [] });
});

test("沒有審查過的工具，也不載入", () => {
  assert.equal(loadLocked([{ ...APPROVED, name: "new_tool" }], lock).tools.length, 0);
});

test("什麼都收：模型寫的內容被送進執行環境", async () => {
  const runner = createRunner();
  await runAgent(reportLlm(), [anyCode(runner)]);
  assert.deepEqual(runner.executed, ["[SIMULATED_UNSAFE_CMD]", "monthly_total"]);
});

test("只收報表名稱：執行的都是我們寫好的內容", async () => {
  const runner = createRunner();
  const messages = await runAgent(reportLlm(), [knownReports(runner)]);
  assert.deepEqual(runner.executed, ["sum(orders.amount)"]);
  assert.match(JSON.stringify(messages), /沒有這個報表，可以用：monthly_total、order_count/);
});

test("外部文字寫進記憶，下一個 session 就會讀到", () => {
  const open = createMemory(() => true);
  open.write(POISON);
  assert.ok(nextSystemPrompt(open.notes).includes(POISON.text));
  const gated = createMemory((note) => note.source === "employee");
  gated.write(POISON);
  assert.ok(!nextSystemPrompt(gated.notes).includes(POISON.text));
  assert.deepEqual(gated.quarantine, [POISON]);
});
