// 練習：混合排序，加上「錯在哪一層」的診斷。分數由測試提供，沒有 embedding，也沒有真的 reranker。

/** 都已經通過權限過濾。沒有權限的段落不可以出現在這裡（M5-02）。 */
export type Candidate = {
  id: string;
  text: string;
  lexical: number; // 關鍵字分數，0 代表沒有命中
  semantic: number; // 語意分數，0 代表無關。兩種分數的單位不同，不可以直接相加
};
export type Passage = { id: string; text: string };
export type Reranker = {
  limit: number; // 融合後的前幾名要送去重排
  score: (passages: Passage[]) => { id: string; score: number }[]; // 順序不拘，分數可以是負的
};
export type RankJob = { candidates: readonly Candidate[]; depth: number; topK: number; rerank?: Reranker };
export type Ranking = {
  considered: string[]; // 融合後、重排前的全部 id，依名次排列
  results: Passage[]; // 最後交給模型的前 topK 段
};

/**
 * 一、檢查，不符合就拋出錯誤：depth、topK、rerank.limit 是 1 以上的整數；id 不可以是空白或重複；
 *     lexical 和 semantic 是 0 以上的有限數字。
 * 二、兩種分數各排一份名單：只收大於 0 的，由高到低，同分時 id 用 < 比較，小的在前，最多取 depth 名。
 * 三、融合：每份名單的第一名得 depth 分，第二名 depth - 1 分，以此類推，沒上榜 0 分，兩份相加。
 *     總分由高到低，同分時一樣用 id 決定。只要上過一份名單，就在 considered 裡。
 * 四、有 rerank 時，把前 limit 名的 id 和 text 交給 score，只呼叫一次，依分數由高到低排。
 *     同分時維持融合後的順序。沒有送去的接在後面，順序不變。沒有任何候選時不可以呼叫。
 *     score 回傳的 id 要和送去的完全一樣，漏掉、重複、多出來，或分數不是有限數字，都拋出錯誤。
 * 五、取前 topK 段。沒有候選就回傳空陣列，不是錯誤。
 * 六、不可以修改 candidates。交給 score 的是複本，它改了也不影響結果。
 */
export function rank(job: RankJob): Ranking {
  throw new Error("TODO");
}

export type Run = {
  relevant: string[]; // 人工標註：回答需要的段落。空的代表資料庫裡沒有答案
  ranking: Ranking;
  citations: { id: string; quote: string }[]; // 模型說它引用了哪一段的哪一句
};
export type Diagnosis = {
  hit: boolean | null; // results 裡至少有一段 relevant
  recall: number | null; // relevant 有多少比例在 results 裡，0 到 1
  notFound: string[]; // relevant 裡，連 considered 都沒有的
  cutOff: string[]; // relevant 裡，在 considered、但沒進 results 的
  coverage: number | null; // results 裡的 relevant，有多少比例被正確引用
  badCitations: number; // 不正確的引用有幾筆
  layer: "ok" | "search" | "ranking" | "generation"; // 最早出錯的一層
};

/**
 * 一、relevant 有重複的 id，只算一次。notFound 和 cutOff 依 relevant 的順序。
 * 二、正確的引用：id 在 results 裡，quote 去掉前後空白之後不是空的，而且一字不差地出現在那一段的 text。
 * 三、分母是 0 就回傳 null，不可以是 0、1 或 NaN：relevant 是空的，hit、recall、coverage 都是 null；
 *     results 裡沒有任何 relevant，coverage 是 null。
 * 四、layer 依序判斷，前面的先算：
 *     有 notFound → "search"；有 cutOff → "ranking"；
 *     有不正確的引用，或 coverage 小於 1 → "generation"；其他 → "ok"。
 * 五、不可以修改 run。
 */
export function diagnose(run: Run): Diagnosis {
  throw new Error("TODO");
}
