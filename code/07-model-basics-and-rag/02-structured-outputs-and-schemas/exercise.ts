// 練習：迷你 JSON Schema 驗證器，加上有上限的修復流程。模型由測試給的函式模擬。

export type Schema =
  | { type: "object"; properties: Record<string, Schema>; required?: string[]; additionalProperties?: boolean }
  | { type: "array"; items: Schema; maxItems?: number }
  | { type: "string"; enum?: string[] }
  | { type: "number"; minimum?: number; maximum?: number }
  | { type: "boolean" };

/**
 * 回傳「全部」的錯誤，沒有錯誤就是空陣列。每個錯誤都以「路徑：」開頭，後面說明怎麼修。
 * 路徑：最外層是 $，欄位是 $.name，陣列是 $.items[0]。
 * - 型別不對：寫出應該是哪一種 type（用 schema 的英文名稱），不再檢查它的裡面。
 *   null 和陣列都不是 object。number 要是有限的數字，"24" 不算。
 * - 缺少 required 的欄位：路徑是那個欄位。
 * - additionalProperties 是 false 時，多出來的欄位都是錯誤，路徑是那個欄位。
 * - 任何一層的物件，自己有 __proto__、constructor 或 prototype 這三個欄位，一律是錯誤，
 *   不管 schema 怎麼寫，也不管 additionalProperties 是什麼。
 * - enum：寫出全部允許的值。minimum／maximum（含邊界）與 maxItems：寫出上下限。
 *   陣列太長時，裡面的項目仍然要檢查。
 */
export function validate(schema: Schema, value: unknown): string[] {
  throw new Error("TODO");
}

export type Reply = { stopReason: string; text: string };
export type Result =
  | { status: "ok"; value: unknown; calls: number }
  | { status: "truncated" | "refused" | "stopped" | "failed" | "needs_review"; errors: string[]; calls: number };
export type Job = {
  schema: Schema;
  maxRetries: number; // 第一次之後，最多再問幾次
  ask: (errors: string[]) => Promise<Reply>; // 第一次收到空陣列，之後收到上一次的全部錯誤
  check?: (value: any) => string[]; // 業務規則，格式正確之後才呼叫
};

/**
 * 一、maxRetries 要是 0 以上的整數，否則 reject，而且不呼叫 ask。
 * 二、每次先看 stopReason，只有 "end_turn" 才可以解析 text。其他情況立刻結束，不重試：
 *     - "max_tokens"、"model_context_window_exceeded" → "truncated"
 *     - "refusal" → "refused"
 *     - 其他任何值 → "stopped"
 * 三、JSON 解析失敗，或 validate 有錯誤：把全部錯誤交給下一次的 ask。
 *     解析失敗的錯誤路徑是 $。不要自己修補文字，例如拿掉 Markdown。
 *     次數用完是 "failed"，errors 是最後一次的錯誤。
 * 四、格式正確之後才呼叫 check。有錯誤是 "needs_review"，不重試。
 * 五、不是 "ok" 的結果都不可以有 value，errors 至少有一項。calls 是呼叫 ask 的次數。
 * 六、ask 與 check 收到的都是複本，它們修改內容不影響結果。執行途中外面改了 schema，也不影響。
 */
export async function repair(job: Job): Promise<Result> {
  throw new Error("TODO");
}
