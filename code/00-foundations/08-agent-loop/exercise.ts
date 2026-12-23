import type { Tool } from "../../shared/tools.ts";

// 練習：agent 可能原地打轉，也可能重複退款。兩者都要由程式擋下。

export type Call = { name: string; input: unknown };

/**
 * 最近 limit 次呼叫是否完全相同（工具名稱與參數都一樣）。
 * 參數的欄位順序不同，仍算相同。呼叫次數不足 limit 時回傳 false。
 * 提示：node:util 的 isDeepStrictEqual。
 */
export function isStuck(calls: Call[], limit = 3): boolean {
  throw new Error("TODO");
}

/**
 * 包裝工具：相同參數只會真正執行一次，之後直接回傳第一次的結果。
 * - 同時收到兩個相同的呼叫，也只能執行一次。
 * - 執行失敗不算數，下次要能重試。
 */
export function once(tool: Tool): Tool {
  throw new Error("TODO");
}
