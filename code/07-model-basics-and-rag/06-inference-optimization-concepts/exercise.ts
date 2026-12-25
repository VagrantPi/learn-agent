// 練習：上線前檢查一種部署方式，估算能同時服務幾個請求，並分開「不能上線」和「要注意」。
// 這是估算，不能取代在真的 GPU 上做壓力測試。

export type Workload = {
  maxInputTokens: number;
  maxOutputTokens: number;
  concurrency: number; // 尖峰時同時處理幾個請求
  restrictedData: boolean; // 資料只能送到核准的地方
};
export type Hosted = {
  kind: "hosted"; // 呼叫供應商的 API
  contextLimit: number; // 輸入加輸出，最多幾個 token
  concurrencyLimit: number; // 供應商允許同時幾個請求
  approvedForRestrictedData: boolean;
};
export type SelfHosted = {
  kind: "self-hosted"; // 自己的 GPU，資料不會離開
  contextLimit: number;
  gpus: number; // 每張 GPU 各放一份完整的模型
  gpuMemoryMB: number;
  weightsMB: number;
  reserveMB: number; // 留給執行環境的空間，可以是 0
  kvKBPerToken: number; // 每個 token 的 KV cache，1024 KB = 1 MB
  quantized: boolean;
  evalRerun: boolean; // 量化之後重新跑過 eval
  licenseAllowsUse: boolean; // 模型的授權允許這個用途
  busyPercent: number; // GPU 平均忙碌的時間，0 到 100 的整數
  hasOnCall: boolean; // 半夜壞了有人處理
};
export type Blocker = "context-exceeded" | "data-not-allowed" | "license-not-allowed" | "model-does-not-fit" | "not-enough-capacity";
export type Warning = "eval-not-rerun" | "nearly-full" | "mostly-idle" | "no-on-call";
export type Report = {
  ready: boolean; // 沒有任何 blocker
  kvMBPerRequest: number | null; // hosted 不知道，是 null
  capacity: number; // 最多同時幾個請求
  blockers: Blocker[];
  warnings: Warning[];
};

/** 示範值：用超過八成算快滿了，忙碌不到三成算多半閒置。 */
export const NEARLY_FULL_PERCENT = 80;
export const MOSTLY_IDLE_PERCENT = 30;

/**
 * 一、檢查，不符合就拋出錯誤：所有數字都是 1 以上的整數；例外是 reserveMB 可以是 0，busyPercent 是 0 到 100。
 * 二、每個請求以最壞情況計算：maxInputTokens + maxOutputTokens。
 * 三、capacity：
 *     hosted：就是 concurrencyLimit。
 *     self-hosted：kvMBPerRequest = 每個請求的 token × kvKBPerToken，換成 MB，無條件進位。
 *     一張 GPU 扣掉 weightsMB 和 reserveMB，看剩下的放得下幾個請求，無條件捨去，最少是 0。再乘上 gpus。
 *     不可以把幾張 GPU 剩下的零頭加起來用。
 * 四、blockers 依這個順序，列出全部成立的：
 *     context-exceeded：每個請求的 token 超過 contextLimit。
 *     data-not-allowed：hosted，restrictedData 是 true，但沒有核准。
 *     license-not-allowed：self-hosted，授權不允許。
 *     model-does-not-fit：self-hosted，一張 GPU 連一個請求都放不下。
 *     not-enough-capacity：concurrency 超過 capacity。已經有 model-does-not-fit 就不用再列。
 * 五、warnings 依這個順序，列出全部成立的：
 *     eval-not-rerun：量化過，但沒有重跑 eval。
 *     nearly-full：放得下，但 concurrency 超過 capacity 的 80%。hosted 也要檢查。
 *     mostly-idle：self-hosted，busyPercent 小於 30。
 *     no-on-call：self-hosted，沒有人值班。
 * 六、警告不影響 ready。不可以修改輸入。
 */
export function assess(workload: Workload, option: Hosted | SelfHosted): Report {
  throw new Error("TODO");
}
