import { createHmac, timingSafeEqual } from "node:crypto";

// 練習：agent 之間的每一則訊息都檢查，收不回來的動作要有看得懂的核准單。沒有模型，也沒有網路。

// ---- 1. 訊息路由 ----

export type Message = {
  id: string;
  taskId: string;          // 同一個任務的訊息都相同，用來追蹤
  parentId: string | null; // 因為收到哪一則訊息，才送出這一則。任務的第一則是 null
  from: string;
  to: string;
  actions: string[];       // 允許收件者做的事
  body: string;
  sentAt: number;
};
export type Signed = Message & { signature: string };

export type RouterConfig = {
  keys: Record<string, string>;     // 每個 agent 的簽章密鑰
  routes: Record<string, string[]>; // 誰可以傳給誰
  starters: Record<string, string[]>; // 誰可以開始新任務，以及最多可以給哪些 actions
  maxDepth: number;                 // 從第一則起算，最多轉交幾次。第一則是 1
  maxMessagesPerTask: number;
  maxAgeMs: number;
  now: () => number;
};
export type Refusal = "stopped" | "invalid" | "signature" | "route" | "stale" | "replay" | "parent" | "escalation" | "cycle" | "too_deep" | "budget";
export type Decision = { accepted: true } | { accepted: false; reason: Refusal };

export type Router = {
  /**
   * 依照 Refusal 的順序檢查，回傳第一個原因。被拒絕的訊息不留下任何影響。
   * - stopped：全部停止了；from 或 to 被停止了；或這個任務已經中止
   * - invalid：id、taskId、from、to、body 不是字串或是空白；parentId 不是 null 也不是有內容的字串；
   *   actions 不是陣列，或裡面有空白；sentAt 不是有限的數字
   * - signature：from 沒有密鑰，或簽章不對
   * - route：to 不在 from 可以傳送的名單
   * - stale：已經送出 maxAgeMs 以上（剛好等於也算），或 sentAt 比現在還晚
   * - replay：同一個 id 已經接受過
   * - parent：parentId 是 null，但 from 不能開始任務，或這個 taskId 已經存在。
   *   有 parentId 時，那則訊息必須接受過、屬於同一個任務，而且當時的收件者就是現在的 from
   * - escalation：actions 有上一則沒有的。第一則則是和 starters 比
   * - cycle：to 已經出現在這條鏈上（從第一則到上一則的所有 from 與 to，加上現在的 from）
   * - too_deep：超過 maxDepth
   * - budget：這個任務已經接受 maxMessagesPerTask 則
   */
  receive(message: Signed): Decision;

  /**
   * 緊急停止。不給參數就全部停止；給 agent 名稱就只停止它。
   * 已經接受過的相關任務，全部標成 aborted：全部停止時是每一個任務，否則是有訊息由它寄出或收到的任務。
   * 名稱不在 keys 就拋出 Error，讓操作的人知道沒有停到。
   */
  stop(agent?: string): void;

  /** 每個任務的狀態。 */
  tasks(): Record<string, "running" | "aborted">;
};

/** 三個上限都必須是正整數，否則拋出 Error。建立之後，外面修改 config 不可以影響它。 */
export function createRouter(config: RouterConfig): Router {
  throw new Error("TODO");
}

// ---- 2. 核准單 ----

export type ApprovalForm = {
  action: string;
  targets: string[];
  impact: { count: number; amount: number };
  reversible: boolean;
  change: { before: string; after: string };
  evidence: { source: string; ref: string }[];
  agentSummary?: string; // 模型寫的說明。可以附上，但不能代替任何欄位
};
export type FormProblem = "action" | "targets" | "impact" | "reversible" | "change" | "evidence";

/**
 * 送給真人之前，檢查核准單的資料夠不夠做決定。照 FormProblem 的順序，列出全部有問題的欄位。
 * - action：不在 actions 清單
 * - targets：不是陣列、是空的、有重複，或有任何一個是空白或含有 "*"
 * - impact：count 和 targets 的數量不同，或 amount 不是 0 以上的整數
 * - reversible：不是 true 或 false
 * - change：before 或 after 不是字串或是空白，或兩個相同
 * - evidence：沒有任何一筆同時符合：source 在 trustedSources 裡，而且 ref 有內容
 * form 可能是任何東西（null、缺少欄位），不可以拋出錯誤。
 */
export function reviewForm(form: unknown, rules: { actions: string[]; trustedSources: string[] }): FormProblem[] {
  throw new Error("TODO");
}

// ---- 已經寫好的工具，直接使用 ----

const digest = (m: Message, key: string) =>
  createHmac("sha256", key).update(JSON.stringify([m.id, m.taskId, m.parentId, m.from, m.to, m.actions, m.body, m.sentAt])).digest();

/** 替訊息加上簽章。 */
export const sign = (message: Message, key: string): Signed => ({ ...message, signature: digest(message, key).toString("hex") });

/** 簽章和內容相符才是 true。任何一個欄位改過都是 false。 */
export function verify(message: Signed, key: string): boolean {
  const actual = Buffer.from(String(message.signature), "hex");
  const expected = digest(message, key);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
