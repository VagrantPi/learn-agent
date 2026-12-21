// 練習：量測 router 有多準，再用固定規則省下不必要的模型呼叫。

export type Classify = (message: string) => Promise<string>;
export type Case = { message: string; expected: string };
export type Rule = { pattern: RegExp; category: string };

/**
 * 用標好答案的案例測試 router。
 * accuracy 是答對比例（0 到 1），mistakes 是答錯的案例，加上實際結果 actual。
 * 沒有案例時拋出錯誤，不要回傳 100%。
 */
export async function evaluate(classify: Classify, cases: Case[]): Promise<{ accuracy: number; mistakes: (Case & { actual: string })[] }> {
  throw new Error("TODO");
}

/**
 * 回傳新的 classify：符合的規則都指向同一類，就直接用那一類，不呼叫模型。
 * 都不符合，或符合的規則指向不同類別時，交給 fallback。
 */
export function rulesFirst(rules: Rule[], fallback: Classify): Classify {
  throw new Error("TODO");
}
