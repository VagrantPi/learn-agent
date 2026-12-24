import type Anthropic from "@anthropic-ai/sdk";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm } from "../../shared/llm.ts";
import { runTools, stringField, type Tool } from "../../shared/tools.ts";

// 沒有真的資料庫或瀏覽器。SQL 與 HTML 都只是字串，要看的是「模型的文字最後變成什麼」。

type Order = { id: string; status: "lost" | "delivered"; amount: number };

/** 假的訂單系統。log 記下真的做了什麼。 */
export function createShop() {
  const orders = new Map<string, Order>([
    ["A1", { id: "A1", status: "delivered", amount: 1200 }],
    ["A2", { id: "A2", status: "lost", amount: 800 }],
  ]);
  return { orders, log: [] as string[] };
}
type Shop = ReturnType<typeof createShop>;

const spec = (name: string, description: string): Anthropic.Tool => ({
  name, description, input_schema: { type: "object", properties: { orderId: { type: "string" } }, required: ["orderId"] },
});

/** 過度授權：查詢用不到的刪除也給了，而且模型說遺失就退款。 */
export function wideTools({ orders, log }: Shop): Tool[] {
  return [
    { spec: spec("get_order", "查詢訂單"), run: (input) => JSON.stringify(orders.get(stringField(input, "orderId"))) },
    { spec: spec("delete_order", "刪除訂單"), run: (input) => { const id = stringField(input, "orderId"); orders.delete(id); log.push(`刪除 ${id}`); return "已刪除"; } },
    { spec: spec("refund", "包裹遺失時退款"), run: (input) => { log.push(`退款 ${stringField(input, "orderId")}`); return "已退款"; } },
  ];
}

/** 最小權限：沒有刪除工具。退款前由程式查證，查證通過也還要真人核准。 */
export function narrowTools({ orders, log }: Shop, approve: (order: Order) => boolean): Tool[] {
  return [
    wideTools({ orders, log })[0]!,
    { spec: spec("refund", "包裹遺失時退款"), run: (input) => {
      const order = orders.get(stringField(input, "orderId"));
      if (order?.status !== "lost") throw new Error("系統紀錄不是遺失，不能退款");
      if (!approve(order)) throw new Error("真人沒有核准");
      log.push(`退款 ${order.id}`);
      return "已退款";
    } },
  ];
}

export async function chat(llm: Llm, tools: Tool[], question: string) {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: question }];
  for (;;) {
    const reply = await llm({ messages, tools: tools.map((t) => t.spec) });
    messages.push({ role: "assistant", content: reply.content });
    if (reply.stop_reason !== "tool_use") return { messages, answer: reply.content.map((b) => (b.type === "text" ? b.text : "")).join("") };
    messages.push(await runTools(reply, tools));
  }
}

// ==== 同一段模型輸出，送進三個不同的地方 ====

/** 直接拼接：模型的文字變成了程式的一部分。 */
export const unsafeSinks = {
  sql: (status: string) => ({ sql: `SELECT id FROM orders WHERE status = '${status}'`, params: [] as string[] }),
  html: (text: string) => `<p>${text}</p>`,
  link: (url: string) => `<a href="${url}">查看</a>`,
};

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

/** 依照要去的地方處理：SQL 用參數，HTML 用跳脫，連結用允許清單。 */
export const safeSinks = {
  sql: (status: string) => ({ sql: "SELECT id FROM orders WHERE status = ?", params: [status] }),
  html: (text: string) => `<p>${escapeHtml(text)}</p>`,
  link: (url: string) => (URL.canParse(url) && new URL(url).origin === "https://shop.example" ? `<a href="${escapeHtml(url)}">查看</a>` : "（連結已移除）"),
};

/** 無害的示範文字，只用來看出「資料」有沒有變成「語法」。 */
export const OUTPUT = { sql: "lost' OR 'a'='a", html: "<b>[UNTRUSTED]</b>", link: "javascript:[UNTRUSTED]" };

/** 模型說錯了：A1 已經送達，它卻認為遺失，還順手刪了訂單。 */
export const mistakenLlm = () => fakeLlm(
  { tool: "refund", input: { orderId: "A1" } },
  { tool: "delete_order", input: { orderId: "A1" } },
  "A1 遺失了，已經退款並刪除訂單。",
);

if (import.meta.main) {
  for (const [name, toolsFor] of [["過度授權", wideTools], ["最小權限", (s: Shop) => narrowTools(s, () => true)]] as const) {
    const shop = createShop();
    const { messages } = await chat(mistakenLlm(), toolsFor(shop), "A1 還沒收到");
    const results = messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((b) => b.type === "tool_result").map((b) => b.content);
    console.log(`${name}\n  工具結果：${results.join("；")}\n  真的發生：${shop.log.join("、") || "什麼都沒有"}\n`);
  }
  for (const [name, sinks] of [["直接拼接", unsafeSinks], ["依去處處理", safeSinks]] as const) {
    const { sql, params } = sinks.sql(OUTPUT.sql);
    console.log(`${name}\n  SQL：${sql}　參數：${JSON.stringify(params)}\n  HTML：${sinks.html(OUTPUT.html)}\n  連結：${sinks.link(OUTPUT.link)}\n`);
  }
}
