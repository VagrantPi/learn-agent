// 練習：把訂單 API 的原始資料，轉換成省 token 又夠用的工具回傳。

export type RawOrder = {
  uuid: string; // 內部主鍵，任何格式都不可以出現在回傳裡
  order_no: string; // 客人和客服都認得的編號，例如 1042
  tracking_id: string; // 追蹤包裹的工具要用它
  created_at: string; // ISO 8601，例如 2026-12-16T03:12:45.123Z
  status: "processing" | "shipping" | "delivered";
  item: string;
  total_cents: number;
  warehouse_code: string;
};
export const STATUS = { processing: "處理中", shipping: "運送中", delivered: "已送達" };

/**
 * rows 已經由新到舊排好。input 由模型填寫，不可信任：
 * - response_format：concise（預設）或 detailed
 * - status：選填，只能是 STATUS 的中文值，用來篩選
 * - offset：選填，從篩選後的第幾筆開始，預設 0
 *
 * 每筆訂單一行：
 * - concise：編號、日期（只要 YYYY-MM-DD）、中文狀態、商品
 * - detailed：再加上金額（元）和「tracking_id=…」
 *
 * 長度：
 * - 整份回傳（包含提示）的 approxTokens 不可以超過 maxTokens
 * - 只能整筆捨棄，不可以把一行切成兩半
 * - 沒列完時，最後一行要寫出還有幾筆、可以用 status 篩選，以及「offset=下一筆的位置」
 * - 就算一筆就超過上限，也至少要列出一筆，否則 offset 永遠不會前進
 *
 * 錯誤（拋出 Error）：
 * - response_format 或 status 不對 → 列出所有可用的值
 * - offset 不是整數或超出範圍 → 寫出符合條件的總筆數
 * 篩選後沒有訂單不算錯誤，回傳一句說明，並建議拿掉 status。
 */
export function formatOrders(rows: RawOrder[], input: unknown, maxTokens = 300): string {
  throw new Error("TODO");
}
