import type { Llm } from "../../shared/llm.ts";

// 練習：同時檢查很多面向，但不要一次送出 100 個請求，也不要把失敗當成通過。

/**
 * 對每個項目執行 fn，同時進行的數量不超過 limit。
 * 結果的順序和 items 相同，與誰先完成無關。
 */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  throw new Error("TODO");
}

export type Review = { rule: string; status: "pass" | "fail" | "error" };

/**
 * 逐條檢查客服回覆草稿，最多同時 3 條，檢查用 main.ts 的 flag。
 * flagged 為 true 是 fail，為 false 是 pass。呼叫失敗是 error，而且不影響其他條。
 */
export async function reviewDraft(llm: Llm, draft: string, rules: string[]): Promise<Review[]> {
  throw new Error("TODO");
}
