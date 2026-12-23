// 練習：agent 有寫檔權限，可以直接改 feature_list.json。做一個守門器，擋下不該有的修改。
import type { Workspace } from "../../shared/workspace.ts";
import type { Feature, Verify } from "./main.ts";

/**
 * 比較修改前後的清單（JSON 文字），回傳所有問題，空陣列代表可以接受。
 * 唯一允許的修改是 passes：
 * - 不是合法的 JSON 陣列 → 一個問題，不用再檢查其他項目
 * - 刪除項目、新增項目、順序改變
 * - passes 以外的任何欄位不同，包含多出或少掉欄位；passes 不是 boolean 也算
 * - 超過一項從 false 改成 true（一次只能推進一項）
 * 從 true 改回 false 可以，數量不限，因為那是發現功能壞掉了。
 * 和某個項目有關的問題，要寫出它的 id。
 * 提示：node:util 的 isDeepStrictEqual。
 */
export function checkListEdit(before: string, after: string): string[] {
  throw new Error("TODO");
}

/** 只實作 feature 這一項。feedback 是上一次被拒絕的原因，第一次是空陣列。它會直接修改工作區。 */
export type Worker = (feature: Feature, feedback: string[]) => Promise<void>;
export type StepResult =
  | { status: "passed"; id: string }
  | { status: "rejected"; id: string; reasons: string[] }
  | { status: "complete" };

/**
 * 推進一項功能：
 * 1. 開始時有未提交的變更 → 拋出 Error，不要執行 worker，也不要還原（那可能是別人的工作）
 * 2. 目標是清單中第一個 passes 為 false 的功能。全部通過就回傳 complete
 * 3. 執行 worker，然後檢查，以下任何一項不成立就是 rejected：
 *    - worker 沒有拋出錯誤
 *    - 清單檔還在，checkListEdit 沒有問題，而且沒有把目標以外的功能改成通過
 *    - 目標通過 verify，原本已通過的功能也都還通過
 *    清單有問題時，不需要再執行 verify
 * 4. rejected：還原到上一個 checkpoint，reasons 至少一項
 *    passed：清單以「執行 worker 之前」的內容為準，只把目標改成 true，然後 commit，訊息包含 id
 * worker 自己有沒有把 passes 改成 true，都不影響結果。
 */
export async function runStep(ws: Workspace, worker: Worker, verify: Verify, feedback: string[] = []): Promise<StepResult> {
  throw new Error("TODO");
}

/**
 * 重複 runStep 直到全部完成。被拒絕時，把 reasons 當成 feedback 交給下一次。
 * 同一項連續被拒絕 maxAttempts 次就停下來，回傳 blocked 與最後的 reasons，交給真人處理。
 * 換到下一項時，feedback 與次數都要重新開始。
 */
export async function runAll(ws: Workspace, worker: Worker, verify: Verify, maxAttempts = 3): Promise<{ status: "complete" } | { status: "blocked"; id: string; reasons: string[] }> {
  throw new Error("TODO");
}
