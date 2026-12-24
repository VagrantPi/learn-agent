import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { coupledContainer, createHands, createSessionStore, demo, provision, RESOURCES, wake } from "./main.ts";

test("sandbox 掛掉變成工具錯誤，由模型決定再試一次", async () => {
  const { events, sandboxes } = await demo();
  assert.deepEqual(events.map((e) => e.type), ["user", "model", "tool_result", "model", "tool_result", "model"]);
  assert.deepEqual(events.flatMap((e) => (e.type === "tool_result" ? [[e.isError, e.text]] : [])), [[true, "Error: sandbox-1 沒有回應"], [false, "2100"]]);
  assert.deepEqual(sandboxes, ["sandbox-1", "sandbox-2"]);
});

test("新的 harness 只靠 sessionId 就能接續", async () => {
  const { first, atCrash, second, requestB } = await demo();
  assert.deepEqual([first, atCrash, second], ["paused", 5, "done"]);
  assert.equal(requestB.messages.length, 5);
  assert.deepEqual(requestB.messages.at(-1), { role: "user", content: [{ type: "tool_result", tool_use_id: "call_2", content: "2100", is_error: false }] });
});

test("用不到 sandbox 的 session，一個都不會建立", async () => {
  assert.deepEqual((await demo()).idleSandboxes, []);
});

test("紀錄放在容器裡，換容器就找不到", () => {
  const old = coupledContainer();
  old.store.create("s1");
  assert.throws(() => coupledContainer().store.getSession("s1"), /沒有這個 session：s1/);
});

test("一般的工具錯誤不會換掉 sandbox；做完的 session 不會再呼叫模型", async () => {
  const store = createSessionStore();
  store.create("s");
  store.emitEvent("s", { type: "user", text: "加總" });
  const hands = createHands((n) => provision(`box-${n}`, RESOURCES));
  const llm = fakeLlm({ tool: "sum_amounts", input: { path: "錯的.csv" } }, { tool: "sum_amounts", input: { path: "orders.csv" } }, "2,100 元");
  assert.equal(await wake(store, "s", llm, hands), "done");
  assert.equal(await wake(store, "s", llm, hands), "done");
  assert.deepEqual(hands.created, ["box-1"]);
  assert.equal(llm.requests.length, 3);
});
