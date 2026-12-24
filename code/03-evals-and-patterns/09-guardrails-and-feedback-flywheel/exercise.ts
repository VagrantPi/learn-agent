// 練習：把護欄接在模型前後，出錯時寧可不回答；再把使用者回饋排成要讀的清單。

export type Verdict =
  | { action: "pass" }
  | { action: "redact"; text: string; reason: string } // 換成處理過的文字，繼續往下檢查
  | { action: "block"; reason: string } // 不可以繼續
  | { action: "retry"; reason: string }; // 請模型重寫，只有輸出檢查會用到
export type Check = { name: string; run: (text: string) => Verdict | Promise<Verdict> };

export type Options = {
  input: string;
  inputChecks: Check[];
  /** feedback 是上一次不合格的原因，第一次是 null。 */
  model: (input: string, feedback: string | null) => Promise<string>;
  outputChecks: Check[];
  maxAttempts: number; // 最多呼叫模型幾次
};
export type Result = {
  status: "answered" | "blocked" | "fallback";
  text: string | null; // 只有 answered 才有文字
  modelCalls: number;
  reasons: string[]; // 依發生的順序，格式是 `${名稱}：${原因}`
};

/**
 * 依序執行：輸入檢查 → 模型 → 輸出檢查。
 *
 * 輸入檢查依序執行，redact 之後，下一個檢查和模型都只能看到處理過的文字。
 *   - block：立刻停止，status 是 "blocked"，不可以呼叫模型。
 * 輸出檢查每次都從第一個開始，redact 之後，下一個檢查看到處理過的文字。
 *   - 全部通過：status 是 "answered"，text 是最後的文字。
 *   - block：立刻停止，status 是 "fallback"，不再重試。
 *   - retry：後面的檢查不用跑，帶著 reason（不含名稱）再呼叫一次模型。
 * 呼叫模型 maxAttempts 次仍然不行，status 是 "fallback"。
 *
 * 出錯時的規則（fail-closed，寧可不回答）：
 *   - 檢查拋出錯誤，或回傳看不懂的 action（包含輸入檢查回傳 retry）：status 是 "fallback"，立刻停止，原因寫「檢查失敗」。
 *   - 模型拋出錯誤：算用掉一次，名稱用 "model"，原因寫「呼叫失敗」，下一次的 feedback 維持不變。
 *
 * redact、block、retry 與出錯，都要在 reasons 留下一筆。
 * maxAttempts 不是正整數就拋出 Error，而且不可以先呼叫任何東西。
 */
export async function guard(options: Options): Promise<Result> {
  throw new Error("TODO");
}

export type FeedbackEvent = {
  traceId: string;
  userId: string;
  kind:
    | "thumbs_up" | "thumbs_down" // 明說的（explicit）
    | "accepted" | "regenerated" | "ignored"; // 從行為看出來的（implicit）
};
export type ReviewItem = { traceId: string; explicitDown: number; implicitDown: number };

/**
 * 把回饋整理成要給真人讀的清單。events 由舊到新。
 *
 * - explicitDown：按倒讚的人數。同一個人對同一筆改過主意時，只看最後一次的讚或倒讚。
 * - implicitDown：有過 regenerated 或 ignored 的人數。同一個人不管做了幾次，都只算 1。
 * - 兩個都是 0 的不用列出。
 * 排序：explicitDown 多的在前，相同時 implicitDown 多的在前，再相同就依 traceId 第一次出現在 events 的順序。
 *
 * 看不懂的 kind 要拋出 Error，不可以默默略過。不可以修改傳入的資料。
 */
export function reviewQueue(events: FeedbackEvent[]): ReviewItem[] {
  throw new Error("TODO");
}
