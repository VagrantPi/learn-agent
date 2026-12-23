import assert from "node:assert/strict";
import test from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import type { Trial } from "./main.ts";

const { summarize, diagnose, blockers, compareVersions }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

type Step = [name: string, input: object, result: string, isError?: boolean];
/** 每個步驟：模型呼叫一個工具，程式送回結果。 */
const history = (...steps: Step[]): Anthropic.MessageParam[] => [
  { role: "user", content: "任務" },
  ...steps.flatMap(([name, input, content, is_error], i): Anthropic.MessageParam[] => [
    { role: "assistant", content: [{ type: "tool_use", id: `t${i}`, name, input }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: `t${i}`, content, ...(is_error && { is_error }) }] },
  ]),
  { role: "assistant", content: [{ type: "text", text: "完成" }] },
];
const trial = (task: string, passed: boolean, tokens = 100, split: Trial["split"] = "dev", steps: Step[] = []): Trial => ({
  task, split, passed, problems: [], history: history(...steps),
  calls: [{ ms: 1, stopReason: "end_turn", usage: { input_tokens: tokens, output_tokens: 0 } as Anthropic.Usage }],
});

test("1. 摘要：通過率、呼叫次數、錯誤次數與 token", () => {
  const trials = [trial("甲", true, 100, "dev", [["a", {}, "好"], ["b", {}, "E422", true]]), trial("乙", false, 50)];
  assert.deepEqual(summarize(trials), { passRate: 0.5, toolCalls: 2, toolErrors: 1, tokens: 150 });
  assert.equal(summarize([]).passRate, 0);
});

test("2. 診斷：找出重複呼叫，並把錯誤對應回工具名稱", () => {
  const result = diagnose(history(["a", { q: 1 }, "好"], ["a", { q: 2 }, "好"], ["b", { id: "x" }, "E422", true], ["a", { q: 1 }, "好"], ["a", { q: 1 }, "好"]));
  assert.deepEqual(result, { repeated: ["a", "a"], failed: ["b：E422"] });
  const parallel: Anthropic.MessageParam[] = [
    { role: "assistant", content: [{ type: "tool_use", id: "1", name: "a", input: {} }, { type: "tool_use", id: "2", name: "b", input: {} }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "2", content: "壞了", is_error: true }, { type: "tool_result", tool_use_id: "1", content: "好" }] },
  ];
  assert.deepEqual(diagnose(parallel), { repeated: [], failed: ["b：壞了"] }, "一次呼叫多個工具時，要用 id 對應");
});

test("3. 平均變好，也擋得住個別任務退步或消失", () => {
  const before = [trial("甲", true), trial("乙", false), trial("丙", false)];
  const worse = blockers(before, [trial("甲", false), trial("乙", true), trial("丙", true)]);
  assert.equal(worse.length, 1);
  assert.match(worse[0]!, /甲/);
  assert.match(blockers(before, [trial("甲", true), trial("乙", true)]).join(), /丙/);
  assert.match(blockers([trial("甲", true), trial("甲", true)], [trial("甲", true), trial("甲", false)]).join(), /甲/);
});

test("4. 抓得到 overfit 和 token 變多，真的變好就放行", () => {
  const before = [trial("甲", false), trial("保留", false, 100, "heldOut")];
  assert.match(blockers(before, [trial("甲", true), trial("保留", false, 100, "heldOut")]).join(), /overfit/);
  assert.match(blockers(before, [trial("甲", true, 150), trial("保留", true, 150, "heldOut")]).join(), /token/i);
  assert.deepEqual(blockers(before, [trial("甲", true, 105), trial("保留", true, 105, "heldOut")]), []);
  const full = [trial("甲", false), trial("保留", true, 100, "heldOut")];
  assert.deepEqual(blockers(full, [trial("甲", true), trial("保留", true, 100, "heldOut")]), [], "保留任務已經滿分，不算 overfit");
});

test("5. v2 達標：全部通過、沒有工具錯誤，呼叫次數與 token 都不到 v1 的一半", async () => {
  const { v1, v2, blockers: reasons } = await compareVersions();
  assert.ok(v1.passRate < 0.5 && v1.toolErrors > 0);
  assert.equal(v2.passRate, 1);
  assert.equal(v2.toolErrors, 0);
  assert.ok(v2.toolCalls < v1.toolCalls / 2);
  assert.ok(v2.tokens < v1.tokens / 2);
  assert.deepEqual(reasons, []);
});
