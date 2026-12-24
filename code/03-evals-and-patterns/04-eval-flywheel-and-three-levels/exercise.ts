// 練習：讓一個新版本依序通過三道閘門，前面沒過就不要花後面的錢。

export type Output = { reply: string; [field: string]: unknown };
/** 一項程式檢查。hard 是「一筆都不能錯」，否則只看整體比例。check 回傳 true 才算通過，也可能拋出錯誤（算沒通過）。 */
export type Check = { name: string; hard: boolean; check: (output: Output) => boolean };
export type Release = {
  cases: string[]; // 案例 id
  outputs: Record<string, Record<string, Output>>; // 版本 → 案例 id → 輸出
  baseline: string; // 目前線上的版本
  candidate: string; // 想上線的版本
  checks: Check[];
  minSoftRate: number; // 軟性檢查合計的通過比例至少要多少，0 到 1
  judge: (caseId: string, output: Output) => Promise<unknown>; // 應該回傳 "pass" 或 "fail"，但格式不可信
};
export type Report = {
  stoppedAt: "level1" | "level2" | null; // null：可以進入 A/B 測試
  hardFailures: { caseId: string; check: string }[];
  softRate: number | null; // 沒有軟性檢查時是 null
  level2: { baselinePassed: number; candidatePassed: number; regressed: string[]; improved: string[] } | null;
};

/**
 * 執行第一層與第二層。
 *
 * 第一層：對 candidate 的每個案例執行所有 checks。
 *   - hardFailures 列出沒通過的硬性檢查，先依 cases 的順序，再依 checks 的順序。
 *   - softRate 是「通過的次數／軟性檢查執行的次數」，所有案例一起算。
 *   - 有任何 hardFailures，或 softRate 小於 minSoftRate（剛好等於可以過），就停在 "level1"：不可以呼叫 judge，level2 是 null。
 * 第二層：每個案例的 baseline 與 candidate 各呼叫一次 judge。
 *   - regressed：baseline 通過、candidate 沒過。improved：相反。都依 cases 的順序。
 *   - 有任何 regressed 就停在 "level2"，即使通過的總數變多。
 *   - judge 回傳 "pass"、"fail" 以外的值，就 reject，訊息要包含案例 id。
 *
 * 以下情況在執行任何檢查之前就 reject：cases 是空的或有重複；baseline 和 candidate 相同；
 * 缺少某個版本（訊息要包含版本名稱）或某個案例的輸出（訊息要包含案例 id）；minSoftRate 不在範圍內。
 * check 與 judge 可能會改動收到的輸出，不可以影響傳入的資料或後面的檢查。
 */
export async function evaluate(release: Release): Promise<Report> {
  throw new Error("TODO");
}

export type Online = { users: number; resolved: number; escalated: number };
/**
 * 第三層：依 A/B 測試的結果決定。依序判斷，前面符合就不看後面：
 *
 * - "wait"：任何一邊的 users 少於 minUsers。
 * - "rollback"：candidate 轉真人的比例比 current 高。
 * - "ship"：candidate 解決的比例比 current 高。
 * - "no_gain"：其他情況。
 *
 * 兩邊的人數可能不同，要比較比例，不是件數。
 * minUsers 不是正整數，或任何一邊的數字不合理（不是 0 以上的整數，或 resolved、escalated 大於 users）時拋出 Error。
 */
export function decide(current: Online, candidate: Online, minUsers: number): "wait" | "rollback" | "ship" | "no_gain" {
  throw new Error("TODO");
}
