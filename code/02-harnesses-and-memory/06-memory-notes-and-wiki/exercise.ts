// 練習：管理會過期的筆記。一個主題只有一個目前的答案，舊的留著供查證。

export type NoteInput = { topic: string; text: string; sources: string[] };
export type Note = NoteInput & { id: string; status: "active" | "superseded"; supersededBy: string | null };
export type SearchOptions = { limit: number; maxTokens: number };

export type NoteStore = {
  /** 新增一條。這個主題已經有 active 的筆記時，拋出 Error，訊息要寫出那一條的 id，讓呼叫端改用 supersede。 */
  add(input: NoteInput): Note;
  /** 用新的筆記取代 oldId。oldId 必須存在、是 active，而且主題相同。舊的改成 superseded，supersededBy 指向新的。 */
  supersede(oldId: string, input: NoteInput): Note;
  /** 這個主題的所有筆記，從舊到新，包含被取代的。沒有就回傳空陣列。 */
  history(topic: string): Note[];
  /**
   * 搜尋 active 的筆記，新的在前。query 用空白分成幾個詞，每個詞都要出現在 topic 或 text 裡，不分大小寫。
   * 依序放入結果，直到數量達到 limit，或再加一條就會讓 text 的 approxTokens 總和超過 maxTokens。遇到放不下的就停，不跳過。
   * more 是符合但沒有放進去的數量。query 是空白，或 limit、maxTokens 不是正整數，就拋出 Error。
   */
  search(query: string, options: SearchOptions): { notes: Note[]; more: number };
};

/**
 * 建立筆記管理器。hasSource 回答某個 transcript 編號存不存在。共同的規則：
 * - topic 或 text 去掉空白後是空的、sources 是空的，或任何一個來源不存在，都拋出 Error
 * - id 依序是 n1、n2、n3…。topic 比較時忽略前後空白與大小寫
 * - 任何一次操作失敗，都不留下改變，也不用掉編號
 * - 傳入與回傳的物件，之後怎麼改都不影響裡面的筆記
 */
export function createNotes(hasSource: (id: string) => boolean): NoteStore {
  throw new Error("TODO");
}
