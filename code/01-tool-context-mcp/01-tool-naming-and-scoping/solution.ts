import type Anthropic from "@anthropic-ai/sdk";
import type { AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { stringField } from "../../shared/tools.ts";
import type { Crm } from "./exercise.ts";

const spec = (name: string, description: string, param: string, paramDescription: string): Anthropic.Tool => ({
  name,
  description,
  strict: true,
  input_schema: { type: "object", properties: { [param]: { type: "string", description: paramDescription } }, required: [param], additionalProperties: false },
});

export function crmTools(crm: Crm): AgentTool[] {
  return [
    {
      spec: spec("crm_customers_search", "用姓名找客戶編號。結果附城市，用來分辨同名的客人是哪一位。", "name", "客人全名"),
      run: async (input) => {
        const name = stringField(input, "name");
        const found = await crm.searchCustomers(name);
        if (found.length === 0) throw new Error(`沒有叫「${name}」的客人。請向客人確認全名。`);
        return found.map((c) => `${c.id}｜${c.name}｜${c.city}`).join("\n");
      },
    },
    {
      spec: spec(
        "crm_customers_get_context",
        "一次取得客人的會員等級、最近買了什麼、交易金額與客服備註。回覆或準備挽留方案前，用它了解這位客人。",
        "customer_id",
        "客戶編號，由 crm_customers_search 取得",
      ),
      run: async (input) => {
        const id = stringField(input, "customer_id");
        // 三個查詢同時送出。交易和備註缺一個還能用，所以失敗時換成一句說明
        const [customer, transactions, notes] = await Promise.all([
          crm.getCustomer(id),
          crm.listTransactions(id).then((rows) => rows.slice(0, 3).map((t) => `- ${t.date} ${t.item} ${t.amount} 元`), () => ["交易暫時無法取得"]),
          crm.listNotes(id).then((rows) => rows.slice(0, 3).map((n) => `- ${n.date} ${n.text}`), () => ["備註暫時無法取得"]),
        ]);
        if (!customer) throw new Error(`沒有編號 ${id} 的客人。請用 crm_customers_search 查詢正確的編號。`);
        return [`${customer.name}（${customer.tier}）`, "最近交易：", ...transactions, "最近備註：", ...notes].join("\n");
      },
    },
  ];
}
