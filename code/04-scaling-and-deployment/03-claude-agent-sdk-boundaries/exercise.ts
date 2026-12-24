// 練習：做一個守在工具前面的關卡。每次工具呼叫都要經過它。
// 規則是這個練習定的，和真的 Claude Agent SDK 不完全相同，差別見課文。

export type ToolCall = { name: string; input: unknown };
export type HookDecision = { decision: "allow" } | { decision: "deny"; reason: string };
export type PreToolHook = {
  name: string;
  /** 只檢查這些工具。沒有寫就檢查全部。 */
  matcher?: string[];
  check: (call: ToolCall) => HookDecision | Promise<HookDecision>;
};

export type Outcome =
  | "ok" // 執行成功
  | "failed" // 執行了，但工具拋出錯誤
  | "denied" // 被 hook 拒絕
  | "error" // hook 自己壞掉，所以不執行
  | "unknown" // 沒有這個工具
  | "limit"; // 超過步數上限

export type AuditEntry = {
  step: number; // 第幾次呼叫 execute，從 1 開始
  tool: string;
  input: unknown; // 呼叫當下的內容
  outcome: Outcome;
  hook: string | null; // "denied" 與 "error" 時，是哪一個 hook。其他是 null
  detail: string; // "error" 時是真正的原因，給工程師看。其他和回傳的 text 相同
};

export type GateOptions = {
  tools: Record<string, (input: unknown) => Promise<string>>;
  hooks: PreToolHook[];
  maxSteps: number; // 最多處理幾次呼叫，被拒絕的也算
  maxOutputChars: number; // 工具的輸出或錯誤訊息最多幾個字（用 length 計算）
};
export type Gate = {
  execute(call: ToolCall): Promise<{ ok: boolean; text: string }>;
  /** 依 step 排序。每次 execute 剛好一筆，不管結果如何。 */
  audit(): AuditEntry[];
};

/**
 * 建立關卡。execute 永遠不拋出錯誤，只有 "ok" 時回傳 ok: true。依序檢查：
 *
 * 1. 超過 maxSteps："limit"，text 是 "已達步數上限"。不執行任何 hook 或工具。
 * 2. tools 裡沒有這個名稱："unknown"，text 是 `沒有這個工具：${name}`。不執行任何 hook。
 * 3. 依照順序，一個一個執行符合 matcher 的 hook：
 *    - allow：繼續下一個。
 *    - deny：馬上停，後面的 hook 和工具都不執行。"denied"，text 是 `被拒絕：${reason}`。
 *    - 拋出錯誤，或回傳的不是有效的 HookDecision（沒有回傳、拼錯、deny 但 reason 是空白）：
 *      一律當成不可以執行，馬上停。"error"，text 固定是 "安全檢查失敗，沒有執行"。
 *      真正的原因只寫進 audit：拋出錯誤時是錯誤的 message，否則是 "hook 回傳無效"。
 * 4. 執行工具一次。成功是 "ok"，text 是工具的輸出。拋出錯誤是 "failed"，text 是 `工具失敗：${message}`。
 *    輸出或 message 超過 maxOutputChars 時，只留前面 maxOutputChars 個字，再接上 `…（已截斷，原本 ${長度} 字）`。
 *
 * hook 和工具拿到的 call 都是各自的複本。任何人修改 call、options 或 audit 的結果，都不可以影響關卡。
 *
 * 設定有錯就拋出 Error：maxSteps 或 maxOutputChars 不是正整數、
 * matcher 是空陣列，或寫了 tools 裡沒有的名稱（拼錯字的 hook 永遠不會執行，等於沒有保護）。
 */
export function createGate(options: GateOptions): Gate {
  throw new Error("TODO");
}
