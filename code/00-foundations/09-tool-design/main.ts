import { claude } from "../../shared/llm.ts";
import { runAgent, type AgentTool } from "../08-agent-loop/main.ts";

export type Order = { id: string; customerId: string; date: string; status: string; total: number; item: string };
const STATUSES = ["處理中", "運送中", "已送達", "已退款"];
const MAX_ROWS = 5;

/** 改良前：直接把內部 API 包成工具。 */
export function queryOrdersBefore(orders: Order[]): AgentTool {
  return {
    spec: {
      name: "query",
      description: "查詢資料。",
      input_schema: { type: "object", properties: { user: { type: "string" }, status: { type: "string" } } },
    },
    run: (input) => {
      const { user, status } = input as { user?: string; status?: string };
      const rows = orders.filter((o) => (!user || o.customerId === user) && (!status || o.status === status));
      if (rows.length === 0) throw new Error("E4001");
      return JSON.stringify(rows);
    },
  };
}

/** 改良後：customerId 來自登入狀態，模型看不到，也無從填錯。 */
export function searchMyOrders(orders: Order[], customerId: string): AgentTool {
  return {
    spec: {
      name: "search_my_orders",
      description:
        "列出目前這位客人的訂單，由新到舊，最多 5 筆。客人提到訂單卻沒有給編號時，用它找出是哪一筆。" +
        "每筆包含編號、下單日、狀態、商品與含運費的總金額（新台幣）。不包含物流細節，要查包裹位置請改用 get_shipment。",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          status: { type: "string", enum: STATUSES, description: "只列出這個狀態的訂單。不確定就不要填。" },
        },
        additionalProperties: false,
      },
    },
    run: (input) => {
      const status = (input as { status?: unknown }).status;
      if (status !== undefined && !STATUSES.includes(status as string)) {
        throw new Error(`沒有「${status}」這個狀態。可用的狀態：${STATUSES.join("、")}`);
      }
      const rows = orders
        .filter((o) => o.customerId === customerId && (status === undefined || o.status === status))
        .sort((a, b) => b.date.localeCompare(a.date));
      if (rows.length === 0) return status ? `沒有「${status}」的訂單。可以不填 status，再查一次全部訂單。` : "這位客人沒有任何訂單。";
      const lines = rows.slice(0, MAX_ROWS).map((o) => `${o.id}｜${o.date}｜${o.status}｜${o.item}｜${o.total} 元`);
      if (rows.length > MAX_ROWS) lines.push(`還有 ${rows.length - MAX_ROWS} 筆較舊的訂單沒有列出，請用 status 縮小範圍。`);
      return lines.join("\n");
    },
  };
}

if (import.meta.main) {
  const orders: Order[] = [
    { id: "1042", customerId: "c-77f3", date: "2026-12-16", status: "運送中", total: 1280, item: "藍牙耳機" },
    { id: "0987", customerId: "c-77f3", date: "2026-11-02", status: "已送達", total: 560, item: "手機殼" },
  ];
  for (const tool of [queryOrdersBefore(orders), searchMyOrders(orders, "c-77f3")]) {
    const result = await runAgent(claude, {
      system: "你是電商客服。先用工具查清楚事實再回答。",
      tools: [tool],
      approve: async () => false,
      onStep: (step, content) => {
        for (const b of content) if (b.type === "tool_use") console.log(`第 ${step} 步：${b.name} ${JSON.stringify(b.input)}`);
      },
    }, "我是王小明，我的耳機怎麼還沒到？");
    console.log(result.text, "\n");
  }
}
