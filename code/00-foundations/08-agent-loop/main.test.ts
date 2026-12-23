import assert from "node:assert/strict";
import test from "node:test";
import { getOrder } from "../02-augmented-llm/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import { getShipment, refundTool, runAgent } from "./main.ts";

const order = { order_id: "1042" };
const setup = (approved: boolean) => {
  const refunds: string[] = [];
  const asked: string[] = [];
  const options = {
    system: "客服",
    tools: [getOrder, getShipment, refundTool((id) => refunds.push(id))],
    approve: async (tool: string) => (asked.push(tool), approved),
  };
  return { refunds, asked, options };
};
const script = [
  { tool: "get_order", input: order },
  { tool: "get_shipment", input: order },
  { tool: "refund_order", input: { ...order, reason: "包裹遺失" } },
];

test("模型決定步驟，直到它不再要求工具", async () => {
  const { options, refunds, asked } = setup(true);
  const result = await runAgent(fakeLlm(...script, "已為您退款。"), options, "還沒到");
  assert.deepEqual([result.status, result.text, result.steps], ["done", "已為您退款。", 4]);
  assert.deepEqual(refunds, ["1042"]);
  assert.deepEqual(asked, ["refund_order"], "只有退款需要核准");
});

test("每一步都看得到之前的環境回饋", async () => {
  const llm = fakeLlm(...script, "好");
  await runAgent(llm, setup(true).options, "還沒到");
  assert.deepEqual(llm.requests.map((r) => r.messages.length), [1, 3, 5, 7]);
  assert.match(JSON.stringify(llm.requests[2]!.messages.at(-1)), /包裹遺失/);
});

test("真人拒絕時不退款，並讓模型知道", async () => {
  const { options, refunds } = setup(false);
  const llm = fakeLlm(...script, "已轉交專人。");
  assert.equal((await runAgent(llm, options, "還沒到")).text, "已轉交專人。");
  assert.deepEqual(refunds, []);
  assert.match(JSON.stringify(llm.requests[3]!.messages.at(-1)), /真人拒絕/);
});

test("到達步數上限就停止，保留完整紀錄給真人", async () => {
  const llm = fakeLlm(...script, "不該走到這裡");
  const result = await runAgent(llm, { ...setup(true).options, maxSteps: 2 }, "還沒到");
  assert.equal(result.status, "step_limit");
  assert.equal(llm.requests.length, 2);
  assert.equal(result.history.length, 5);
});
