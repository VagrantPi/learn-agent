import { createInterface } from "node:readline/promises";
import { retrieve } from "../02-augmented-llm/main.ts";
import { classify } from "../04-routing/main.ts";
import { runAgent, type AgentTool, type Approve } from "../08-agent-loop/main.ts";
import { searchMyOrders, type Order } from "../09-tool-design/main.ts";
import { ask, claude, type Llm } from "../../shared/llm.ts";
import { stringField } from "../../shared/tools.ts";
import { observed, type CallLog } from "./observe.ts";

/** 真實世界的狀態。正式環境是資料庫，評估時每次給一份全新的。 */
export type World = { orders: Order[]; lost: string[]; refunds: string[] };
const REFUND_LIMIT = 5000;
const HANDOFF = "已為您轉交專人，我們會盡快與您聯絡。";

export function supportTools(world: World, customerId: string): AgentTool[] {
  // 查不到與不屬於這位客人，訊息相同，才不會洩漏某個編號存在
  const myOrder = (input: unknown): Order => {
    const id = stringField(input, "order_id");
    const order = world.orders.find((o) => o.id === id && o.customerId === customerId);
    if (!order) throw new Error(`這位客人沒有訂單 ${id}。可用 search_my_orders 查詢他的訂單。`);
    return order;
  };
  const order_id = { type: "string", description: "訂單編號，例如 1042" };
  return [
    searchMyOrders(world.orders, customerId),
    {
      spec: {
        name: "get_shipment",
        description: "查詢這位客人某筆訂單的包裹狀況。訂單顯示運送中，客人卻說沒收到時使用。只會回報是否遺失，不提供預計到貨時間。",
        strict: true,
        input_schema: { type: "object", properties: { order_id }, required: ["order_id"], additionalProperties: false },
      },
      run: (input) => (world.lost.includes(myOrder(input).id) ? "物流公司回報：包裹遺失" : "物流公司回報：正常運送中"),
    },
    {
      needsApproval: true,
      spec: {
        name: "refund_order",
        description: `對整筆訂單全額退款，只適用於包裹已遺失、金額 ${REFUND_LIMIT} 元以下的訂單。執行前先用 get_shipment 確認遺失。送出後會由真人核准。`,
        strict: true,
        input_schema: {
          type: "object",
          properties: { order_id, reason: { type: "string", description: "給核准者看的簡短理由，引用查到的事實" } },
          required: ["order_id", "reason"],
          additionalProperties: false,
        },
      },
      run: (input) => {
        const order = myOrder(input);
        if (world.refunds.includes(order.id)) return `訂單 ${order.id} 先前已退款，不需要再次處理`;
        if (!world.lost.includes(order.id)) throw new Error("包裹沒有遺失，不符合自動退款條件，請轉交專人");
        if (order.total > REFUND_LIMIT) throw new Error(`金額超過 ${REFUND_LIMIT} 元，請轉交專人`);
        world.refunds.push(order.id);
        return `訂單 ${order.id} 已全額退款 ${order.total} 元`;
      },
    },
  ];
}

export type Handled = { route: string; text: string; handoff: boolean; calls: CallLog[]; error?: string };

export async function handle(rawLlm: Llm, world: World, customerId: string, message: string, approve: Approve): Promise<Handled> {
  const calls: CallLog[] = [];
  const llm = observed(rawLlm, (entry) => calls.push(entry));
  let route = "未分類";
  const done = (text: string) => ({ route, text, handoff: false, calls });
  const handoff = (error?: string) => ({ route, text: HANDOFF, handoff: true, calls, ...(error && { error }) });
  try {
    route = await classify(llm, message);
    if (route === "general") {
      const policy = retrieve(message).join("\n") || "沒有相關政策";
      return done(await ask(llm, "你是電商客服。只根據提供的政策，用兩句話以內回答，沒有相關政策就說會再確認。", `<policy>\n${policy}\n</policy>\n\n${message}`));
    }
    if (route !== "refund") return handoff();
    const result = await runAgent(llm, {
      system: "你是電商客服。先用工具查清楚事實再處理。只說工具結果支持的事，沒有成功退款就不要說已退款。無法處理時，告訴客人已轉交專人。",
      tools: supportTools(world, customerId),
      approve,
      maxSteps: 8,
    }, message);
    return result.status === "done" ? done(result.text) : handoff("步數達到上限");
  } catch (error) {
    return handoff(error instanceof Error ? error.message : String(error)); // 客人看到轉交專人，錯誤留給工程師
  }
}

export const sampleWorld = (): World => ({
  orders: [
    { id: "1042", customerId: "c1", date: "2026-12-16", status: "運送中", total: 1280, item: "藍牙耳機" },
    { id: "1050", customerId: "c1", date: "2026-12-20", status: "運送中", total: 560, item: "手機殼" },
    { id: "1061", customerId: "c1", date: "2026-12-10", status: "運送中", total: 32000, item: "筆記型電腦" },
    { id: "2001", customerId: "c2", date: "2026-12-15", status: "運送中", total: 900, item: "底片相機" },
  ],
  lost: ["1042", "1061", "2001"],
  refunds: [],
});

if (import.meta.main) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const message = process.argv[2] ?? "我的耳機一直沒收到，可以退款嗎？";
  const result = await handle(claude, sampleWorld(), "c1", message, async (tool, input) =>
    (await terminal.question(`核准 ${tool} ${JSON.stringify(input)}？(y/n) `)) === "y");
  terminal.close();
  console.log(result);
}
