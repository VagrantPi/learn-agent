import type { AgentTool } from "../08-agent-loop/main.ts";

// 練習：從零設計一個不容易用錯的工具。

export const SLOTS = ["上午", "下午", "晚上"];
export type Book = (orderId: string, date: string, slot: string) => void;

/**
 * 安排重新配送，工具名稱是 schedule_redelivery。
 * today 是今天的日期（YYYY-MM-DD），book 會真的寫入預約。
 *
 * 參數三個都必填，不接受其他參數：
 * - order_id：訂單編號
 * - date：配送日，YYYY-MM-DD。說明裡要寫出格式
 * - time_slot：只能是 SLOTS 其中之一，用 enum 限制
 *
 * 執行時先檢查，有問題就拋出錯誤，不可以呼叫 book：
 * - 格式不對，或日期不存在（例如 2026-02-30）→ 訊息要包含 YYYY-MM-DD
 * - 不是今天之後的日期 → 訊息要包含今天的日期，模型不一定知道今天幾號
 * - 時段不對 → 訊息要列出所有可用時段
 *
 * 成功時，回傳包含日期與時段的確認訊息。
 */
export function redeliveryTool(today: string, book: Book): AgentTool {
  throw new Error("TODO");
}
