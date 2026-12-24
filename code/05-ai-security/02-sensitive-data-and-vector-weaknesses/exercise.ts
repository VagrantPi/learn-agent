// 練習：做一個多租戶的文件檢索。沒有權限的內容，連「比對」都不可以碰到。

export type Doc = {
  id: string; // 同一個租戶裡不重複。不同租戶可能剛好用同一個 id
  tenantId: string;
  roles: string[]; // 哪些角色可以讀
  text: string; // 用空行（\n\n）分成好幾段，每一段在索引裡是一筆
};
export type Caller = { tenantId: string; roles: string[] };
export type Hit = { docId: string; text: string };

/** 相似度，越大越像，0 代表無關。真實系統是比對向量，這裡由測試提供。 */
export type Score = (query: string, chunk: string) => number;

export type Store = {
  /**
   * 新增或整份取代。舊版的每一段都要從索引移除。標記刪除過的文件，再次 upsert 就恢復。
   * id、tenantId 是空白，或 roles 是空的、含有空白的角色：拋出 Error。沒有標權限的文件不可以收。
   */
  upsert(doc: Doc): void;

  /** 標記刪除，立刻搜尋不到。索引由 purge 清除。回傳有沒有找到這份文件，已經標記過的算沒有找到。 */
  markDeleted(tenantId: string, id: string): boolean;

  /** 清除已標記的文件和它們的索引，回傳清掉幾份文件。 */
  purge(): number;

  /**
   * 搜尋。caller 的 tenantId 是空白，或 roles 是空的、含有空白的角色：拋出 Error，不可以當成「看全部」。
   *
   * 1. 先選出 caller 可以讀的段落：租戶相同、至少有一個角色相同、沒有標記刪除。
   *    其他段落不可以交給 score，因為比對的時間與分數也會洩漏它們存在。
   * 2. 依分數由大到小取前 limit 筆，分數不大於 0 的不要。同分時，先加入索引的在前面。
   * 3. 遮罩：Email 換成 [EMAIL]，台灣手機號碼（0912345678、0912-345-678）換成 [PHONE]。
   *
   * 結果只有 docId 和 text，不可以有分數。limit 不是正整數就拋出 Error。
   */
  search(caller: Caller, query: string, limit: number): Hit[];

  /** 文件與索引的數量，給對帳用。包含已標記、還沒清除的。 */
  stats(): { docs: number; chunks: number };
};

/** 外面修改傳入的 doc，不可以影響已經存好的內容。 */
export function createStore(score: Score): Store {
  throw new Error("TODO");
}
