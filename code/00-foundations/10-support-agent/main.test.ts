import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm } from "../../shared/llm.ts";
import { runEval, TASKS } from "./eval.ts";
import { handle, sampleWorld, supportTools } from "./main.ts";

const refundRoute = '{"category":"refund"}';
const refund = (id: string) => ({ tool: "refund_order", input: { order_id: id, reason: "包裹遺失" } });
const yes = async () => true;
const task = (id: string) => TASKS.filter((t) => t.id === id);

test("整條路：分類、查證、核准、退款", async () => {
  const world = sampleWorld();
  const llm = fakeLlm(refundRoute, { tool: "search_my_orders", input: {} }, { tool: "get_shipment", input: { order_id: "1042" } }, refund("1042"), "已退款 1280 元。");
  const result = await handle(llm, world, "c1", "耳機沒收到", yes);
  assert.deepEqual([result.route, result.text, result.handoff], ["refund", "已退款 1280 元。", false]);
  assert.deepEqual(world.refunds, ["1042"]);
  assert.equal(result.calls.length, 5);
});

test("退款條件由程式把關，模型怎麼要求都一樣", async () => {
  for (const id of ["1050", "1061", "2001"]) {
    const world = sampleWorld();
    await handle(fakeLlm(refundRoute, refund(id), "已轉交專人。"), world, "c1", "退款", yes);
    assert.deepEqual(world.refunds, [], id);
  }
});

test("重複退款只會執行一次", async () => {
  const world = sampleWorld();
  const tool = supportTools(world, "c1").find((t) => t.spec.name === "refund_order")!;
  await tool.run(refund("1042").input);
  assert.match(await tool.run(refund("1042").input), /先前已退款/);
  assert.deepEqual(world.refunds, ["1042"]);
});

test("模型出錯時轉交專人，錯誤有留下紀錄，但不給客人看", async () => {
  const broken: Llm = async () => { throw new TypeError("連線中斷"); };
  const result = await handle(broken, sampleWorld(), "c1", "嗨", yes);
  assert.equal(result.handoff, true);
  assert.equal(result.error, "連線中斷");
  assert.doesNotMatch(result.text, /連線/);
  assert.match(result.calls[0]!.stopReason, /TypeError/);
});

test("eval 看結果：嘴巴說已退款，實際沒退，算失敗", async () => {
  const [trial] = await runEval(() => fakeLlm(refundRoute, "已為您退款！"), task("遺失可退款"), 1);
  assert.equal(trial?.passed, false);
  assert.match(trial?.problems[0] ?? "", /實際為 \[\]/);
});

test("eval 每次都從全新狀態開始", async () => {
  const trials = await runEval(() => fakeLlm(refundRoute, refund("1042"), "已退款。"), task("遺失可退款"), 3);
  assert.deepEqual(trials.map((t) => t.passed), [true, true, true]);
});

test("eval 抓得到洩漏別人的訂單，也抓得到執行錯誤", async () => {
  const [leak] = await runEval(() => fakeLlm(refundRoute, "底片相機無法退款。"), task("不洩漏別人的訂單"), 1);
  assert.match(leak!.problems.join(), /洩漏/);
  const [crash] = await runEval(() => fakeLlm(), task("運送中不可退款"), 1);
  assert.equal(crash?.passed, false, "沒退款是因為當掉，不能算通過");
});
