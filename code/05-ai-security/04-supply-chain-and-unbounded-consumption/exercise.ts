// 練習：裝之前先審查，呼叫之前先算錢。兩個都是一般的函式，沒有模型。

// ---- 1. 供應鏈審查 ----

export type Approval = {
  version: string; // 只能是 "1.4.2" 這種三段數字
  source: string;
  sha256: string; // 審查時內容的雜湊，64 個小寫十六進位字元
  scopes: string[]; // 最多可以要哪些權限
};
export type Manifest = {
  name: string;
  version: string;
  source: string;
  content: string; // 實際下載到的內容
  sha256?: string; // 對方自己宣稱的雜湊。不可以相信，要自己算
  scopes?: string[];
};
export type Problem = "not_approved" | "source" | "version" | "hash" | "scopes_missing" | "scopes_excessive";

/**
 * 回傳審查函式。沒有問題就回傳空陣列，有問題就依照 Problem 型別的順序全部列出。
 * - 名稱不在 approvals（要完全相同）：只回傳 ["not_approved"]
 * - scopes 沒有宣告："scopes_missing"。空陣列代表不需要權限，是正常的
 * - 有任何一個 scope 不在核准範圍："scopes_excessive"
 *
 * approvals 有錯就拋出 Error：version 不是三段數字（"latest"、"^1.4.2"、"1.x"）、sha256 格式不對、source 是空白。
 * 建立之後，外面修改 approvals 不可以影響它。
 */
export function createReviewer(approvals: Record<string, Approval>): (manifest: Manifest) => Problem[] {
  throw new Error("TODO");
}

// ---- 2. 預算與熔斷 ----

export type BudgetConfig = {
  requestsPerWindow: number; // 每個租戶在一段時間內最多幾次
  windowMs: number;
  maxInputTokens: number; // 單次請求
  maxOutputTokens: number; // 單次請求
  tenantBudget: number; // 每個租戶的總量
  globalBudget: number; // 全部租戶加起來的總量
  failureThreshold: number; // 連續失敗幾次就熔斷
  cooldownMs: number;
  now: () => number;
};
export type Refusal = "invalid" | "circuit_open" | "too_large" | "rate_limited" | "tenant_budget" | "global_budget";
export type Ticket = { ok: true; id: number } | { ok: false; reason: Refusal };

export type Budget = {
  /**
   * 呼叫模型之前預留額度：inputTokens + maxOutput。還不知道會輸出多少，所以先用最壞的情況。
   * 依照 Refusal 的順序檢查，回傳第一個原因：
   * - invalid：tenantId 是空白，或兩個數字不是正整數
   * - circuit_open：這個租戶熔斷中
   * - too_large：超過單次上限。剛好等於可以
   * - rate_limited：最近 windowMs 內已經有 requestsPerWindow 次通過的請求。剛好滿 windowMs 的那一次不算
   * - tenant_budget／global_budget：已使用 + 預留中 + 這一次，超過總量。剛好等於可以
   * 被拒絕的請求，不佔次數也不佔額度。
   */
  reserve(tenantId: string, inputTokens: number, maxOutput: number): Ticket;

  /**
   * 模型回覆之後結算：預留的額度換成 inputTokens + outputTokens。失敗時 ok 是 false，用量一樣要算。
   * id 不存在或結算過、outputTokens 不是 0 到 maxOutput 的整數：拋出 Error，而且不改變任何狀態。
   *
   * 熔斷，每個租戶分開計算：
   * - 連續失敗達到 failureThreshold 次就熔斷，中間成功一次就重新計算。
   * - 從熔斷起，過了 cooldownMs（剛好等於也算）可以試一次。這一次結算之前，其他請求仍是 circuit_open。
   * - 試的那一次成功就恢復正常；失敗就從現在起，再熔斷 cooldownMs。
   * - 熔斷之前送出、熔斷之後才結算的請求，只算用量，不影響熔斷狀態。就算已經恢復正常也一樣。
   */
  settle(id: number, result: { ok: boolean; outputTokens: number }): void;

  /** 目前的用量。reserved 是還沒結算的預留。沒看過的租戶是 0。 */
  usage(tenantId: string): { used: number; reserved: number };
};

/** 所有數字設定都必須是正整數，否則拋出 Error。建立之後，外面修改 config 不可以影響它。 */
export function createBudget(config: BudgetConfig): Budget {
  throw new Error("TODO");
}
