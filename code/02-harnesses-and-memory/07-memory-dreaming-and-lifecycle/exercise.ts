// 練習：背景整理的最後一關。把一批提案安全地套用到記憶，重跑、失敗或刪除資料時都不會留下錯誤。

export type Memory = { id: string; text: string; sources: string[]; expiresAt: string | null }; // expiresAt 是 ISO 時間，null 代表不會過期
export type Store = {
  nextId: number; // 下一條記憶的編號，例如 3 代表 m3。只會增加
  memories: Memory[];
  appliedBatches: string[]; // 已經套用過的批次 id
  deletedSources: string[]; // 使用者要求刪除的 transcript 編號
};
export type Proposal =
  | { op: "add"; text: string; sources: string[]; expiresAt: string | null }
  | { op: "merge"; ids: string[]; text: string }
  | { op: "remove"; id: string };
export type Batch = { id: string; proposals: Proposal[] };
export type Options = {
  sessionOf: ReadonlyMap<string, string>; // transcript 編號 → 它屬於哪個 session
  now: string; // ISO 時間
  minSessions: number; // 一件事至少要在幾個不同的 session 出現過，才能變成長期記憶
};

/**
 * 回傳套用之後的新 store。不可以修改傳入的 store 與 batch，回傳的內容也不可以和它們共用物件。
 *
 * 一、先清理：移除已過期的記憶（expiresAt 等於 now 也算過期），以及來源中有任何一個在 deletedSources 裡的記憶。
 *     batch 已經套用過時也要清理，然後就結束，不處理提案。
 * 二、依序處理提案。後面的提案看得到前面的結果。
 *     - add：text 不是空白；每個來源都在 sessionOf 裡，而且不在 deletedSources 裡；來源至少涵蓋 minSessions 個不同的 session；
 *       expiresAt 是 null，或晚於 now 的有效時間。
 *       已經有相同的 text（忽略前後空白）時不新增，只把還沒有的來源加到那一條後面。
 *     - merge：ids 至少兩個、不重複，而且都存在；text 不是空白，也不可以和 ids 以外的記憶相同。
 *       產生一條新記憶，放在最後，並移除原本的。來源依序合併、去掉重複；expiresAt 取最早的，全部都是 null 才是 null。
 *     - remove：id 必須存在。
 * 三、把 batch.id 加入 appliedBatches。
 *
 * 任何一項提案不合法，就拋出 Error，訊息包含「第 N 項」（從 1 開始）。整批都不套用。
 * 新增的 text 存成去掉前後空白的版本，sources 去掉重複。時間的時區可能不同，要用 Date.parse 比較。
 * store 的內容與 now 都已經檢查過，不用再驗證。
 */
export function applyBatch(store: Store, batch: Batch, options: Options): Store {
  throw new Error("TODO");
}
