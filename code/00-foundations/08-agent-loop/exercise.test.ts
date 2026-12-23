import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { Tool } from "../../shared/tools.ts";

const { isStuck, once }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const call = (id: string, name = "get_order") => ({ name, input: { order_id: id } });
const toolThat = (run: Tool["run"]): Tool => ({ spec: { name: "refund", input_schema: { type: "object" } }, run });

test("1. 連續相同的呼叫算卡住，次數不足或中間不同則不算", () => {
  assert.equal(isStuck([call("1"), call("1"), call("1")]), true);
  assert.equal(isStuck([call("1"), call("1")]), false);
  assert.equal(isStuck([call("1"), call("2"), call("1")]), false);
  assert.equal(isStuck([call("1"), call("1"), call("1", "refund")]), false);
});

test("2. 只看最近幾次，且不受欄位順序影響", () => {
  assert.equal(isStuck([call("9"), call("1"), call("1")], 2), true);
  assert.equal(isStuck([call("1"), call("1"), call("9")], 2), false);
  assert.equal(isStuck([{ name: "t", input: { a: 1, b: 2 } }, { name: "t", input: { b: 2, a: 1 } }], 2), true);
});

test("3. 相同參數只執行一次，不同參數各自執行", async () => {
  let runs = 0;
  const tool = once(toolThat(() => `第 ${++runs} 次`));
  assert.equal(await tool.run({ id: "1" }), "第 1 次");
  assert.equal(await tool.run({ id: "1" }), "第 1 次");
  assert.equal(await tool.run({ id: "2" }), "第 2 次");
});

test("4. 同時收到兩個相同的呼叫，也只執行一次", async () => {
  let runs = 0;
  const tool = once(toolThat(async () => (runs++, await sleep(2), "好")));
  assert.deepEqual(await Promise.all([tool.run({ id: "1" }), tool.run({ id: "1" })]), ["好", "好"]);
  assert.equal(runs, 1);
});

test("5. 失敗後可以重試", async () => {
  let runs = 0;
  const tool = once(toolThat(async () => {
    if (++runs === 1) throw new Error("逾時");
    return "好";
  }));
  await assert.rejects(async () => tool.run({ id: "1" }), /逾時/);
  assert.equal(await tool.run({ id: "1" }), "好");
});
