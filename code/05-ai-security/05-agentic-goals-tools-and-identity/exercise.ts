import { createHmac, timingSafeEqual } from "node:crypto";

// 練習：替 agent 簽發範圍很小的權杖，每次呼叫工具前都檢查。沒有模型，也沒有真的身分系統。

/** 一個人或一個 agent 可以做的事。 */
export type Scope = {
  tenantId: string;
  actions: string[];   // 例如 "orders.refund"。要完全相同，沒有萬用字元
  resources: string[]; // 例如 "A2"
  maxAmount: number;   // 單次金額上限
  maxCalls: number;    // 最多呼叫幾次
  expiresAt: number;   // 到這個時間就失效
};
/** 要交給 agent 的權限：範圍，加上「誰可以用」和「為了什麼」。 */
export type Grant = Scope & { agentId: string; goalId: string };
export type Call = { agentId: string; goalId: string; tenantId: string; action: string; resource: string; amount: number };

export type Refusal =
  | "invalid_call" | "invalid_token" | "revoked" | "expired" | "wrong_agent" | "wrong_goal"
  | "wrong_tenant" | "action" | "resource" | "amount" | "call_limit";
export type Decision = { allowed: true } | { allowed: false; reason: Refusal };

export type AuthorityConfig = {
  secret: string;
  maxTtlMs: number;    // 權杖最長的有效時間
  now: () => number;
  newId: () => string; // 每張權杖的編號
};

export type Authority = {
  /**
   * 使用者把一部分權限交給 agent，回傳權杖。以下情況拋出 Error：
   * - grant 有錯：任何文字是空白；actions 或 resources 是空的，或含有 "*"；maxAmount 不是 0 以上的整數；
   *   maxCalls 不是正整數；expiresAt 不是整數、不晚於現在，或超過 now + maxTtlMs（剛好等於可以）
   * - grant 超過 user：租戶不同，actions 或 resources 有 user 沒有的，三個數字任何一個比較大
   */
  issue(user: Scope, grant: Grant): string;

  /**
   * agent 把自己的一部分權限，再交給另一個 agent。規則和 issue 相同，只是上限變成手上的權杖。另外：
   * - goalId 必須和手上的權杖相同
   * - 手上的權杖無效、已撤銷或過期，就拋出 Error
   */
  delegate(token: string, grant: Grant): string;

  /**
   * 執行工具之前檢查。依照 Refusal 的順序，回傳第一個原因：
   * - invalid_call：任何文字不是字串或是空白，或 amount 不是 0 以上的整數
   * - invalid_token：簽章不對
   * - revoked：這張權杖，或它的任何一層上游被撤銷了
   * - expired：now 到了 expiresAt（剛好等於也算）
   * - call_limit：這張權杖，或它的任何一層上游，次數用完了
   * 通過才算一次，而且所有上游都要一起算。被拒絕的不算。
   */
  check(token: string, call: Call): Decision;

  /** 撤銷權杖。從它交出去的權杖，也全部失效。權杖無效就拋出 Error。 */
  revoke(token: string): void;
};

/** 建立之後，外面修改傳進來的物件，不可以影響權杖。 */
export function createAuthority(config: AuthorityConfig): Authority {
  throw new Error("TODO");
}

// ---- 已經寫好的工具，直接使用 ----

const signature = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest();

/** 把資料變成有簽章的字串。內容看得到，但改了就會被發現。 */
export function seal(data: unknown, secret: string): string {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${body}.${signature(body, secret).toString("base64url")}`;
}

/** 驗證簽章並還原資料。被改過、不是我們簽的、或格式不對，都回傳 undefined。 */
export function open(token: string, secret: string): unknown {
  const [body, mac, ...rest] = String(token).split(".");
  if (!body || !mac || rest.length > 0) return undefined;
  const expected = signature(body, secret);
  const actual = Buffer.from(mac, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return undefined;
  return JSON.parse(Buffer.from(body, "base64url").toString());
}
