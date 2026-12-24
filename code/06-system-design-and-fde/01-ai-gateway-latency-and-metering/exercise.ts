// 練習：AI gateway 的路由與計量帳本。供應商由測試給的 call 模擬，沒有模型，也沒有網路。

export type Tier = "small" | "large";
/** 三個數字不重疊。cached 是從 prompt cache 讀取的 token。 */
export type Usage = { input: number; cached: number; output: number };
/** 每 100 萬 token 的價格，單位是 micro-USD，都是 0 以上的整數。 */
export type Price = { input: number; cached: number; output: number };
/** 數字是 HTTP 狀態碼。 */
export type Failure = number | "timeout" | "policy_block";
export type Request = { requestId: string; tenantId: string; feature: string; tier: Tier; prompt: string };
export type Call = (providerId: string, request: Request) => Promise<{ ok: true; text: string; usage: Usage } | { ok: false; error: Failure }>;

export type Config = {
  prices: Record<string, Price>; // 供應商 id → 價格
  routes: Record<Tier, string[]>; // 每一級依序嘗試的供應商
  allowed: Record<string, string[]>; // 租戶 id → 合約允許的供應商
};
export type Result = {
  status: "ok" | "stopped" | "exhausted" | "not_allowed";
  provider: string | null; // 成功的那一家，沒有就是 null
  text: string | null;
  failures: { provider: string; error: Failure }[]; // 失敗的嘗試，依發生順序
};
export type Entry = Usage & { requestId: string; tenantId: string; feature: string; provider: string; costMicro: number };
export type Total = { requests: number; costMicro: number };
export type Gateway = {
  handle: (request: Request) => Promise<Result>;
  ledger: () => Entry[]; // 依記帳的順序
  totals: (by: "tenantId" | "feature") => Record<string, Total>;
};

/**
 * 一、建立時檢查設定，不符合就直接拋出錯誤：價格都是 0 以上的整數；routes 裡的供應商都要有價格。
 *     之後外面再修改 config，不可以影響 gateway。
 * 二、handle 依 routes[tier] 的順序嘗試，而且只能用 allowed 允許這個租戶使用的供應商。
 *     - requestId、tenantId、feature 有任何一個是空白，或租戶不在 allowed 裡：reject，不呼叫任何供應商。
 *     - 一家都不能用：status 是 "not_allowed"。
 *     - 429、500 到 599、"timeout"：換下一家。全部試完是 "exhausted"。
 *     - 其他錯誤（400、401、"policy_block"，以及沒列出的）：立刻停止，status 是 "stopped"。
 *     - 成功：status 是 "ok"，並記一筆帳。
 * 三、費用 = 三種 token 各自乘上價格，加總後除以 1,000,000，無條件進位一次。
 *     usage 有負數、NaN 或不是整數：reject，不記帳，也不換下一家。
 * 四、同一個 requestId 只會成功一次、只記一筆：
 *     - 成功之後重送：回傳相同的結果，不再呼叫供應商。
 *     - 第一次還在執行就重送：等同一個結果，不另外呼叫。
 *     - 內容不同（任何欄位）卻用了相同的 requestId：reject。
 *     - 沒有成功（包含 reject）的可以重試，重試時內容也可以不同。
 * 五、交給 call 的請求、回傳的結果、帳本與總計，都是複本，外面改了不影響 gateway。
 */
export function createGateway(config: Config, call: Call): Gateway {
  throw new Error("TODO");
}
