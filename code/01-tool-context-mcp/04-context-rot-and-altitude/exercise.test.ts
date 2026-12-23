import assert from "node:assert/strict";
import test from "node:test";
import { approxTokens } from "../../shared/tokens.ts";
import type { Library } from "./exercise.ts";

const { assembleContext }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const bodies: Record<string, string> = {
  "policy/refund": `退款全文。${"退款細節說明。".repeat(20)}`,
  "policy/lost": `遺失全文。${"遺失細節說明。".repeat(20)}`,
  "guide/pairing": `配對全文。${"配對細節說明。".repeat(20)}`,
};
function setup() {
  const calls: string[] = [];
  const library: Library = {
    rules: [
      { topics: [], text: "共用規則：不要猜。" },
      { topics: ["refund"], text: "退款規則：先確認日期。" },
      { topics: ["product"], text: "故障規則：一次一步。" },
    ],
    examples: [
      { topic: "refund", kind: "符合條件", text: "範例甲：到貨三天，可以退款。" },
      { topic: "refund", kind: "符合條件", text: "範例乙：到貨四天，可以退款。" },
      { topic: "product", kind: "排除故障", text: "範例丙：先重新配對。" },
      { topic: "refund", kind: "拒絕", text: "範例丁：超過期限，說明原因。" },
      { topic: "refund", kind: "轉交專人", text: "範例戊：金額有爭議，轉交專人。" },
    ],
    refs: [{ id: "policy/refund", title: "退款條件" }, { id: "policy/lost", title: "包裹遺失" }, { id: "guide/pairing", title: "耳機配對" }],
    load: async (id) => { calls.push(id); return bodies[id]!; },
  };
  return { library, calls };
}
const task = { topics: ["refund" as const], preload: ["policy/refund", "policy/lost"] };

test("1. 只放和任務有關的規則，共用規則一定在", async () => {
  const { system } = await assembleContext(task, setup().library, 5000);
  assert.match(system, /共用規則/);
  assert.match(system, /退款規則/);
  assert.doesNotMatch(system, /故障規則/);
});

test("2. 範例要符合主題、種類不重複，而且有數量上限", async () => {
  const { system } = await assembleContext(task, setup().library, 5000);
  assert.match(system, /範例甲/);
  assert.match(system, /範例丁/);
  assert.doesNotMatch(system, /範例乙|範例丙|範例戊/);
  assert.match((await assembleContext(task, setup().library, 5000, 3)).system, /範例戊/);
});

test("3. 每份文件都有索引，但只載入指定的文件", async () => {
  const { library, calls } = setup();
  const { system, loaded, dropped } = await assembleContext({ ...task, preload: ["policy/refund"] }, library, 5000);
  for (const { id, title } of library.refs) assert.ok(system.includes(id) && system.includes(title), `索引少了 ${id}`);
  assert.deepEqual(calls, ["policy/refund"]);
  assert.ok(system.includes(bodies["policy/refund"]!));
  assert.deepEqual([loaded, dropped], [["policy/refund"], []]);

  const other = setup();
  await assert.rejects(assembleContext({ ...task, preload: ["policy/refund", "policy/nope"] }, other.library, 5000), /policy\/nope/);
  assert.deepEqual(other.calls, []);
});

test("4. 超出預算時，先捨棄範例，再把文件退回索引", async () => {
  const full = approxTokens((await assembleContext(task, setup().library, 5000)).system);
  const seen = new Set<string>();
  for (let max = full; max >= full - 320; max -= 5) {
    const { system, loaded, dropped } = await assembleContext(task, setup().library, max);
    assert.ok(approxTokens(system) <= max, `用了 ${approxTokens(system)}，上限 ${max}`);
    assert.deepEqual(dropped, ["拒絕", "符合條件", "policy/lost", "policy/refund"].slice(0, dropped.length));
    assert.deepEqual(loaded, task.preload.filter((id) => !dropped.includes(id)));
    for (const id of task.preload) {
      assert.equal(system.includes(bodies[id]!), loaded.includes(id));
      assert.ok(system.includes(id), "退回索引後，模型仍要知道有這份文件");
    }
    assert.match(system, /共用規則[\s\S]*退款規則/);
    seen.add(dropped.join());
  }
  assert.ok(seen.size >= 4, "預算逐漸變小時，應該一次只捨棄一項");
});

test("5. 連規則和索引都放不下，就要報錯", async () => {
  await assert.rejects(assembleContext(task, setup().library, 10), Error);
  await assert.doesNotReject(assembleContext({ topics: [], preload: [] }, setup().library, 200));
});
