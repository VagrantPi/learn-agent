import type Anthropic from "@anthropic-ai/sdk";
import type { AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { pickTool } from "../../shared/rule-model.ts";
import { schemaTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";

// ---- 既有的後端：每個 endpoint 只做一件小事 ----

export type Backend = {
  findCustomer: (email: string) => Promise<{ id: string; name: string } | undefined>;
  listOrders: (customerId: string) => Promise<{ id: string; item: string; status: string }[]>;
  getShipment: (orderId: string) => Promise<{ location: string; updated: string } | undefined>;
};

const wrapper = (name: string, description: string, param: string): Anthropic.Tool => ({
  name,
  description,
  input_schema: { type: "object", properties: { [param]: { type: "string", description: param } }, required: [param], additionalProperties: false },
});

/** 改良前：一個 endpoint 包一個工具，三個服務的搜尋都只叫「搜尋」。 */
export const WRAPPERS: Anthropic.Tool[] = [
  wrapper("get_customer_by_email", "取得客戶。", "email"),
  wrapper("get_customer", "取得客戶。", "id"),
  wrapper("list_orders", "列出訂單。", "customer_id"),
  wrapper("get_order", "取得訂單。", "id"),
  wrapper("get_shipment", "取得包裹。", "order_id"),
  wrapper("list_shipment_events", "列出包裹事件。", "shipment_id"),
  wrapper("search", "搜尋內容。", "q"),
  wrapper("search_items", "搜尋內容。", "q"),
  wrapper("find", "搜尋內容。", "keyword"),
];

const spec = (name: string, description: string, param: string, paramDescription: string): Anthropic.Tool => ({
  name,
  description,
  strict: true,
  input_schema: { type: "object", properties: { [param]: { type: "string", description: paramDescription } }, required: [param], additionalProperties: false },
});

/** 改良後：名稱是「服務_資源_動作」，每個工具對應一件客服真的會做的事。 */
export const TRACK_SPEC = spec(
  "shop_orders_track",
  "用 Email 查客人的訂單與包裹位置。客人問訂單狀態、包裹到哪裡、為什麼還沒到貨時使用。",
  "customer_email",
  "客人的 Email",
);
export const AGENT_SPECS: Anthropic.Tool[] = [
  TRACK_SPEC,
  spec("helpdesk_tickets_search", "搜尋過去的客服工單。想知道客人以前反映過什麼、當時怎麼處理時使用。", "query", "關鍵字"),
  spec("helpcenter_articles_search", "搜尋說明中心的公開文章。客人問退貨政策、運費規定時使用。", "query", "關鍵字"),
];

/** 把三個 endpoint 串起來。中間的 customer id 只在程式裡流動，不經過模型。 */
export function trackOrders(backend: Backend): AgentTool {
  return {
    spec: TRACK_SPEC,
    run: async (input) => {
      const email = stringField(input, "customer_email");
      const customer = await backend.findCustomer(email);
      if (!customer) throw new Error(`找不到 ${email} 的客人。請向客人確認下單時使用的 Email。`);
      const orders = await backend.listOrders(customer.id);
      if (orders.length === 0) return `${customer.name} 沒有任何訂單。`;
      const lines = await Promise.all(orders.map(async (o) => {
        const shipment = o.status === "運送中" ? await backend.getShipment(o.id) : undefined;
        return `${o.id}｜${o.item}｜${o.status}${shipment ? `｜${shipment.location}（${shipment.updated}）` : ""}`;
      }));
      return lines.join("\n");
    },
  };
}

// ---- 量測：看得出該用哪個工具嗎？ ----

/** right 列出所有可接受的第一步，兩組工具各有自己的答案。 */
export const CASES = [
  { request: "客人問包裹到哪裡了", right: ["get_customer_by_email", "shop_orders_track"] },
  { request: "查這位客人的訂單狀態", right: ["get_customer_by_email", "shop_orders_track"] },
  { request: "客人以前反映過類似的問題嗎？查過去的工單", right: ["search_items", "helpdesk_tickets_search"] },
  { request: "找說明中心的退貨政策", right: ["search", "helpcenter_articles_search"] },
  { request: "運費規定是什麼", right: ["search", "helpcenter_articles_search"] },
];

export function accuracy(specs: Anthropic.Tool[], cases: { request: string; right: string[] }[]): number {
  return cases.filter((c) => c.right.includes(pickTool(specs, c.request) ?? "")).length / cases.length;
}

if (import.meta.main) {
  for (const [label, specs] of [["改良前", WRAPPERS], ["改良後", AGENT_SPECS]] as const) {
    console.log(`${label}：${specs.length} 個工具，規格約 ${schemaTokens(specs)} tokens，選對 ${accuracy(specs, CASES) * CASES.length} / ${CASES.length}`);
    for (const c of CASES) console.log(`  ${c.request} → ${pickTool(specs, c.request) ?? "分不出來"}`);
  }
}
