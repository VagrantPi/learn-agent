// 練習：候選詞的過濾與正規化。票數由測試提供，沒有模型，也沒有亂數。

export type Candidate = { token: string; weight: number };
export type Options = { temperature: number; topK?: number; topP?: number };
export type Chance = { token: string; probability: number };

/**
 * 一、檢查，不符合就拋出錯誤（temperature 是 0 的時候也要檢查其他欄位）：
 *     - temperature：0 以上的有限數字。
 *     - topK：沒有給，或 1 以上的整數。可以比候選詞多。
 *     - topP：沒有給，或大於 0、小於等於 1 的數字。
 *     - token 不可以重複。
 * 二、丟掉權重不是正的有限數字的候選詞（0、負數、NaN、Infinity）。一個都不剩就拋出錯誤。
 * 三、由高到低排序。同分時 token 用 < 比較，小的在前。輸入的順序不可以影響結果。
 * 四、temperature 是 0：只回傳第一名，probability 是 1。
 * 五、其他情況依序做，每一步之後都讓總和回到 1：
 *     1. temperature：每個權重先除以最大的權重，再取 (1 / temperature) 次方。
 *     2. topK：只留前 K 名。
 *     3. topP：從第一名開始累加，加到 topP 就停，讓累加達到 topP 的那一個也留下。
 *        比較時容許 1e-9 的浮點誤差。所以至少會留下第一名。
 * 六、不可以修改傳進來的 candidates。
 */
export function distribution(candidates: readonly Candidate[], options: Options): Chance[] {
  throw new Error("TODO");
}

/**
 * 依骰子值選一個 token。roll 要在 0 以上、小於 1，否則拋出錯誤；空的清單也拋出錯誤。
 * 從第一名開始累加，roll 小於累加值的那一個就是答案。
 * 浮點誤差讓總和略小於 1、roll 又很接近 1 時，回傳最後一個。
 */
export function pick(chances: readonly Chance[], roll: number): string {
  throw new Error("TODO");
}
