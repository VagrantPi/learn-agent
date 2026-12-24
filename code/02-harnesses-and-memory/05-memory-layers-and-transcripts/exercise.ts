// 練習：保存不能改寫的 transcript，再把筆記組成每個 session 都會帶著的 context。

/** 一筆原始紀錄。tags 是當下做的標記，例如 ["重要"]。 */
export type Entry = { id: string; session: string; text: string; tags: string[] };

export type TranscriptLog = {
  /**
   * 新增一筆。id、session 或 text 去掉空白後是空的，或 id 已經存在，就拋出 Error，紀錄保持不變。
   * 之後修改傳入的物件，不可以影響紀錄。
   */
  append(entry: Entry): void;
  /** 找不到時回傳 undefined。 */
  get(id: string): Entry | undefined;
  /** 依新增的順序。 */
  list(): Entry[];
};

/** get 與 list 回傳的內容，不管怎麼改（包括 tags），都不可以影響紀錄。回傳複本或凍結的物件都可以。 */
export function createLog(): TranscriptLog {
  throw new Error("TODO");
}

export type Note = { id: string; text: string; sources: string[]; priority: number };
export type Injected = {
  text: string; // 放進 system 的內容
  included: string[]; // 放進去的筆記 id，順序和 text 相同
  omitted: string[]; // 合格但放不下的筆記 id，依優先順序
  rejected: string[]; // 不合格的筆記 id，依傳入的順序
};

/** 有筆記放不下時，text 的最後一行。 */
export const moreLine = (count: number) => `（另有 ${count} 條，用 memory_search 查詢）`;

/**
 * 組裝注入的 context。
 * - 不合格：text 去掉空白後是空的、sources 是空的，或任何一個來源不在 log 裡
 * - 合格的依 priority 由大到小，同分維持傳入的順序。不可以修改傳入的 notes
 * - 每條一行：`- 內容（來源1、來源2）`。內容裡的換行改成一個空格，否則一條筆記可以偽裝成好幾條
 * - approxTokens(text) 不可以超過 maxTokens，最後的 moreLine 也算在內。全部放得下就全部放，不需要 moreLine
 * - 某一條放不下就跳過，繼續試後面比較短的
 * - 連 moreLine 都放不下時，text 是空字串，omitted 仍要列出
 * - maxTokens 不是正整數就拋出 Error
 */
export function assembleContext(log: TranscriptLog, notes: Note[], maxTokens: number): Injected {
  throw new Error("TODO");
}
