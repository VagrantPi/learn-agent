// 練習：把 eval 和觀測資料，變成能拿來做決定的數字。

export type Result = { task: string; passed: boolean };

/** 每個任務的通過率，0 到 1。例：{ "遺失可退款": 0.67 } */
export function passRates(results: Result[]): Record<string, number> {
  throw new Error("TODO");
}

/**
 * 找出退步的任務：改版後的通過率低於改版前，依 before 的順序回傳名稱。
 * 改版後消失的任務也算退步，因為沒有測到不等於沒問題。
 */
export function regressions(before: Record<string, number>, after: Record<string, number>): string[] {
  throw new Error("TODO");
}

/**
 * 第 p 百分位數（0 < p <= 100），用 nearest-rank：
 * 由小到大排序後，取第 ceil(p / 100 * 數量) 個。不可以改動傳入的陣列。空陣列要拋出錯誤。
 */
export function percentile(values: number[], p: number): number {
  throw new Error("TODO");
}

export type Usage = {
  input_tokens: number; // 不包含快取的部分
  output_tokens: number;
  cache_creation_input_tokens: number | null;
  cache_read_input_tokens: number | null;
};
/** 每一百萬 token 的美元價格 */
export type Price = { input: number; output: number; cacheWrite: number; cacheRead: number };

/** 多次呼叫的總費用（美元）。四種 token 的價格不同，都要算進去。 */
export function costUsd(usages: Usage[], price: Price): number {
  throw new Error("TODO");
}
