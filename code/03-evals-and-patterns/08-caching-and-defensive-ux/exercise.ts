// 練習：做一個不會給錯人、不會過期的回答快取，並決定畫面要提醒使用者什麼。

export type KeyParts = { tenantId: string; model: string; promptVersion: string; input: string };

/**
 * 產生快取的 key。四個欄位只要有一個不同，key 就必須不同。
 *
 * input 先整理：去掉頭尾空白，中間連續的空白（包含換行）變成一個空格。
 * 除此之外都要保留，大小寫、數字、標點不同，就算不同的問題。其他三個欄位原樣使用。
 *
 * 任何欄位是空的（只有空白也算）就拋出 Error。少了租戶卻繼續做，會把資料給錯人。
 */
export function cacheKey(parts: KeyParts): string {
  throw new Error("TODO");
}

export type Answer = { text: string; sources: string[] };
export type Cache = {
  /** 找不到或過期時回傳 null。 */
  get(key: string, now: number): Answer | null;
  set(key: string, answer: Answer, now: number): void;
};

/**
 * 建立一個快取。時間都由 now（毫秒）傳入，不要讀系統時鐘。
 *
 * - 存進去之後未滿 ttlMs 毫秒才有效，剛好滿 ttlMs 就算過期。讀取不會延長期限，重新 set 才會。
 * - 最多放 maxEntries 筆。要放「新的 key」而已經滿了時，先清掉所有過期的；
 *   還是滿的，就淘汰最久沒有使用的那一筆。成功的 get 和 set 都算使用。
 * - 更新已經存在的 key，不會淘汰別人。
 * - 呼叫端事後修改傳入或拿到的物件，都不可以影響快取的內容。
 *
 * ttlMs 或 maxEntries 不是正整數，就拋出 Error。
 */
export function createCache(options: { ttlMs: number; maxEntries: number }): Cache {
  throw new Error("TODO");
}

export type Outcome = {
  status: "ok" | "error"; // 模型有沒有成功回答
  sources: string[]; // 已經由程式確認存在的來源
  action: { name: string; risk: "low" | "high" } | null; // 模型想執行的操作
  fromCache: boolean;
};
export type Flag =
  | "show_fallback" // 顯示備用說明
  | "offer_human" // 提供真人客服
  | "ai_disclaimer" // 說明內容由 AI 產生，可能有誤
  | "show_sources" // 列出來源
  | "no_source_warning" // 提醒沒有找到依據
  | "show_cached_time" // 顯示這是什麼時候的回答
  | "require_confirmation"; // 執行前要使用者確認

/**
 * 決定畫面要做哪些事，依照下面的順序回傳。
 *
 * status 是 "error"：只回傳 "show_fallback"、"offer_human"。其他一律不看，也不執行任何操作。
 * status 是 "ok"：
 *   1. "ai_disclaimer"（一定有）
 *   2. 有來源 "show_sources"，沒有來源 "no_source_warning"
 *   3. 來自快取 "show_cached_time"
 *   4. 有操作，而且 risk 不是 "low"："require_confirmation"。資料可能來自外部，看不懂的 risk 當成高風險
 *
 * status 是 "ok"、來自快取、卻帶著操作：拋出 Error。操作不可以從快取重播，否則會退款兩次。
 */
export function uxFlags(outcome: Outcome): Flag[] {
  throw new Error("TODO");
}
