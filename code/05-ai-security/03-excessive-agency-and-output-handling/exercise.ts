// 練習：模型想做事，先過政策；模型寫的字，先過去處。

// ---- 1. 政策：這個動作可以做嗎？ ----

export type Request = {
  role: string; // 由登入系統提供，不是模型說的
  tool: string;
  action: string;
  args: Record<string, unknown>;
};
export type PolicyConfig = {
  /** 這個應用程式開放的工具，以及每個工具有哪些動作。 */
  allowedTools: Record<string, string[]>;
  /** 每個角色可以做的動作，寫成 "工具.動作"，例如 "orders.read"。沒有萬用字元。 */
  grants: Record<string, string[]>;
  /** 需要真人核准的動作，格式同上。 */
  highRisk: string[];
  approvalTtlMs: number; // 核准多久後失效
  now: () => number;
  newToken: () => string; // 產生不會重複的令牌
};
export type Decision = { allowed: boolean; reason: "ok" | "unknown_action" | "not_granted" | "needs_approval" };
export type AuditEntry = Request & Decision;

export type Policy = {
  /** 真人核准「這一個」請求，回傳令牌。 */
  approve(request: Request): string;
  /**
   * 依序檢查，回傳第一個不符合的原因：
   * 1. 工具不在 allowedTools，或沒有這個動作："unknown_action"
   * 2. 角色沒有這個動作的授權（包含沒有這個角色）："not_granted"
   * 3. highRisk 的動作沒有有效的令牌："needs_approval"。令牌有效的條件：
   *    由 approve 發出、請求內容完全相同（角色、工具、動作、參數）、還沒用過，
   *    而且 now() - 核准時間 < approvalTtlMs。
   * 都通過就是 "ok"。只有這時才算用掉令牌。
   */
  check(request: Request, token?: string): Decision;
  /** 每次 check 一筆，依照順序。不放令牌。 */
  audit(): AuditEntry[];
};

/** 外面修改 config、request 或 audit 的結果，都不可以影響政策。 */
export function createPolicy(config: PolicyConfig): Policy {
  throw new Error("TODO");
}

// ---- 2. 去處是網頁：連結 ----

/**
 * 回傳 `<a href="${網址}" rel="noopener noreferrer">${文字}</a>`。
 * 文字和網址都要跳脫 & < > " '，依序換成 &amp; &lt; &gt; &quot; &#39;。
 *
 * 網址只允許完整的 http: 或 https:，大小寫不拘，並使用 new URL(url).href 的結果。
 * 含有空白或控制字元、有帳號密碼（https://a:b@c.example）、相對路徑、其他協定，都不可以變成連結：只回傳跳脫後的文字。
 */
export function renderLink(text: string, url: string): string {
  throw new Error("TODO");
}

// ---- 3. 去處是資料庫：查詢 ----

/** 模型只能選欄位和運算子，不能寫 SQL。左邊是模型用的名稱，右邊是真正的欄位。 */
export const COLUMNS: Record<string, string> = { status: "status", total: "total_amount", created: "created_at" };
export const OPERATORS: Record<string, string> = { eq: "=", gt: ">", lt: "<" };

/**
 * 把模型輸出的 JSON 變成參數化查詢。例如：
 *   {"filters":[{"field":"total","op":"gt","value":100}],"orderBy":"created"}
 * 變成：
 *   sql:    "SELECT id FROM orders WHERE customer_id = ? AND total_amount > ? ORDER BY created_at LIMIT 50"
 *   params: [customerId, 100]
 *
 * filters 依照順序，用 AND 連接，可以是空陣列。orderBy 可以省略，省略時沒有 ORDER BY。
 * customer_id 永遠是第一個條件，值由程式傳入，不是模型決定的。
 *
 * 有下列情況就拋出 Error：
 * - text 超過 maxChars 個字（要在解析之前檢查），或不是合法的 JSON 物件。
 * - 有 filters、orderBy 以外的欄位，或 filter 裡有 field、op、value 以外的欄位。
 * - filters 不是陣列，欄位或運算子不在上面的清單裡。
 * - value 不是字串或有限的數字。
 * - customerId 是空白。
 */
export function queryFromModel(text: string, customerId: string, maxChars: number): { sql: string; params: (string | number)[] } {
  throw new Error("TODO");
}
