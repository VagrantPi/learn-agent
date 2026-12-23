import type Anthropic from "@anthropic-ai/sdk";
import type { Trial } from "./main.ts";

// 練習：把評估結果變成「哪裡壞了」和「能不能上線」。
// 執行評估用 main.ts 的 runToolEval 與 supportTools，token 用 totalTokens。

export type Summary = {
  passRate: number; // 0 到 1，沒有資料時為 0
  toolCalls: number; // 模型要求呼叫工具的總次數
  toolErrors: number; // is_error 的 tool_result 總數
  tokens: number;
};
export function summarize(trials: Trial[]): Summary {
  throw new Error("TODO");
}

export type Diagnosis = {
  repeated: string[]; // 用相同參數重複呼叫的工具。第一次不算，之後每重複一次列一次
  failed: string[]; // 每次失敗一筆，格式為「工具名稱：錯誤內容」
};
/**
 * 從 transcript 找線索，都依發生順序排列。
 * 錯誤的 tool_result 只有 tool_use_id，要自己對應回工具名稱。
 */
export function diagnose(history: Anthropic.MessageParam[]): Diagnosis {
  throw new Error("TODO");
}

/**
 * 回傳所有不能上線的理由，空陣列代表可以上線：
 * - 有任務的通過率變低或消失 → 每個任務一句，要包含任務名稱
 *   （同一個任務可能跑了多次。可以用 M0-10 的 passRates 與 regressions）
 * - 開發任務（split 為 dev）的通過率提高，保留任務（heldOut）卻沒有提高，
 *   而且保留任務還沒全部通過 → 一句包含「overfit」的理由
 * - tokens 比改版前多 10% 以上 → 一句包含「token」的理由
 */
export function blockers(before: Trial[], after: Trial[]): string[] {
  throw new Error("TODO");
}

/** 用同一組任務各跑一次 v1（規格與回傳都是 v1）與 v2，回傳兩份摘要，以及 v2 不能上線的理由。 */
export async function compareVersions(): Promise<{ v1: Summary; v2: Summary; blockers: string[] }> {
  throw new Error("TODO");
}
