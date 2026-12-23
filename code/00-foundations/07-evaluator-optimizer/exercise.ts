// 練習：決定何時該停，並檢查 evaluator 本身可不可信。

export type Decision = "pass" | "limit" | "stalled" | "continue";

/**
 * counts 是每一輪的問題數量，最後一個是最新一輪，至少有一個。依下列順序判斷：
 * 1. 最新一輪沒有問題 → "pass"
 * 2. 已達 maxRounds 輪 → "limit"
 * 3. 最近兩輪都沒有比「更早之前的最佳成績」更好 → "stalled"（至少三輪才需要判斷）
 * 4. 其他 → "continue"
 */
export function decide(counts: number[], maxRounds: number): Decision {
  throw new Error("TODO");
}

/** 同一封信，真人和 evaluator 各自判斷是否合格。 */
export type Label = { human: boolean; evaluator: boolean };

/**
 * agreement：兩者一致的比例，0 到 1。
 * falsePass：真人說不合格，evaluator 卻放行的數量。
 * falseFail：真人說合格，evaluator 卻擋下的數量。
 * 沒有資料時拋出錯誤。
 */
export function calibrate(labels: Label[]): { agreement: number; falsePass: number; falseFail: number } {
  throw new Error("TODO");
}
