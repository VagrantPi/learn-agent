import type Anthropic from "@anthropic-ai/sdk";
import type { AgentTool } from "../../00-foundations/08-agent-loop/main.ts";

// 練習：客服接到電話，要先了解這位客人。把五個 CRUD wrapper 重構成兩個工具。

export type Crm = {
  searchCustomers: (name: string) => Promise<{ id: string; name: string; city: string }[]>;
  getCustomer: (id: string) => Promise<{ id: string; name: string; tier: string } | undefined>;
  listTransactions: (id: string) => Promise<{ date: string; item: string; amount: number }[]>; // 由新到舊
  listNotes: (id: string) => Promise<{ date: string; text: string }[]>; // 由新到舊
};

const crud = (name: string, description: string, param: string): Anthropic.Tool => ({
  name,
  description,
  input_schema: { type: "object", properties: { [param]: { type: "string", description: param } }, required: [param], additionalProperties: false },
});
/** 重構前。五個工具，說明幾乎一樣。 */
export const CRUD: Anthropic.Tool[] = [
  crud("list_customers", "取得客戶資料。", "name"),
  crud("get_customer_by_id", "取得客戶資料。", "id"),
  crud("list_transactions", "取得客戶資料。", "customer_id"),
  crud("get_transaction", "取得交易資料。", "transaction_id"),
  crud("list_notes", "取得客戶資料。", "customer_id"),
];

/** 測試會用規則模型讀你的名稱與說明，看它選不選得對。說明要用得上這些情境的用詞。 */
export const CASES = [
  { request: "用姓名找客戶編號", right: ["crm_customers_search"] },
  { request: "有兩位同名的客人，找出是哪一位", right: ["crm_customers_search"] },
  { request: "了解這位客人的會員等級", right: ["crm_customers_get_context"] },
  { request: "客人最近買了什麼，交易金額多少", right: ["crm_customers_get_context"] },
  { request: "看客服備註，準備挽留方案", right: ["crm_customers_get_context"] },
];

/**
 * 回傳兩個工具，順序不限：
 *
 * crm_customers_search：參數 name。
 * - 每位客人一行，要有編號、姓名、城市，讓模型分得出同名的人
 * - 找不到就拋出錯誤，訊息要包含查詢的姓名
 *
 * crm_customers_get_context：參數 customer_id。
 * - 說明或參數說明裡，要寫出編號可以從 crm_customers_search 取得
 * - 一次回傳姓名、會員等級、最近 3 筆交易、最近 3 則備註
 * - 沒有這位客人就拋出錯誤，訊息要提到 crm_customers_search
 * - 交易或備註其中一個查詢失敗，仍要回傳其他資料，並寫出「交易暫時無法取得」或「備註暫時無法取得」
 *
 * 兩個工具的參數都必填，不接受其他參數。兩份規格合計要比 CRUD 短。
 */
export function crmTools(crm: Crm): AgentTool[] {
  throw new Error("TODO");
}
