// 同樣三個問題，比較關鍵字、語意、混合，以及加上重排的結果。
// 沒有真的 embedding 或 reranker：語意用人工標籤代替，重排分數是寫好的劇本。

export type Doc = { id: string; text: string; tags: string[] };
/** 假設都已經通過權限過濾（M5-02）。 */
export const DOCS: Doc[] = [
  { id: "ts-999", text: "錯誤 TS-999：發卡銀行拒絕這筆付款，請換一張卡。", tags: ["錯誤碼", "付款"] },
  { id: "ts-101", text: "錯誤 TS-101：登入逾時，請重新登入。", tags: ["錯誤碼", "登入"] },
  { id: "codes", text: "看到錯誤碼時，先記下代碼，再聯絡客服。", tags: ["錯誤碼", "說明"] },
  { id: "refund-time", text: "退款會在 5 個工作天內，退回原本的付款方式。", tags: ["退款", "時間"] },
  { id: "refund-how", text: "申請退款：打開訂單，點選「退款」，再選原因。", tags: ["退款", "步驟"] },
  { id: "account", text: "修改帳戶名稱：到帳戶設定，點選「編輯」。", tags: ["帳戶", "設定"] },
];

/** terms 給關鍵字搜尋，tags 模擬「意思」，relevant 是人工標註的正確段落。 */
export type Question = { ask: string; terms: string[]; tags: string[]; relevant: string[] };
export const QUESTIONS: Question[] = [
  { ask: "TS-999 是什麼？", terms: ["TS-999"], tags: ["錯誤碼", "說明"], relevant: ["ts-999"] },
  { ask: "錢多久會回到我的帳戶？", terms: ["錢", "帳戶"], tags: ["退款", "時間"], relevant: ["refund-time"] },
  { ask: "出現 TS-999，已經扣的錢多久退回？", terms: ["TS-999", "退回"], tags: ["退款", "時間"], relevant: ["ts-999", "refund-time"] },
];

const DEPTH = 5; // 每種搜尋最多取幾名
/** 依分數排名，沒有命中的不列入。同分時維持 DOCS 的順序。 */
const ranked = (score: (doc: Doc) => number): string[] =>
  DOCS.map((d) => ({ id: d.id, score: score(d) })).filter((d) => d.score > 0).sort((a, b) => b.score - a.score).slice(0, DEPTH).map((d) => d.id);

export const byKeyword = (q: Question) => ranked((d) => q.terms.filter((t) => d.text.includes(t)).length);
export const byMeaning = (q: Question) => ranked((d) => q.tags.filter((t) => d.tags.includes(t)).length);

/** 只看名次，不看分數：第一名 5 分、第二名 4 分……沒上榜 0 分，兩份名單相加。 */
export function fuse(...lists: string[][]): string[] {
  const points = new Map<string, number>();
  for (const list of lists) list.forEach((id, place) => points.set(id, (points.get(id) ?? 0) + DEPTH - place));
  return [...points].sort(([, a], [, b]) => b - a).map(([id]) => id);
}

/** 假的 reranker：真的模型會把問題和每一段一起讀過再評分，這裡直接用標準答案當劇本。 */
export const rerank = (q: Question, ids: string[]): string[] =>
  [...ids].sort((a, b) => Number(q.relevant.includes(b)) - Number(q.relevant.includes(a)));

/** 該找到的段落，有幾個真的在前 k 名。 */
export const recallAt = (k: number, ids: string[], relevant: string[]): string => `${relevant.filter((id) => ids.slice(0, k).includes(id)).length}/${relevant.length}`;

export const METHODS: Record<string, (q: Question) => string[]> = {
  關鍵字: byKeyword,
  語意: byMeaning,
  混合: (q) => fuse(byKeyword(q), byMeaning(q)),
  "混合＋重排": (q) => rerank(q, fuse(byKeyword(q), byMeaning(q))),
};

if (import.meta.main) {
  for (const q of QUESTIONS) {
    console.log(`${q.ask}（要找到：${q.relevant.join("、")}）`);
    for (const [name, method] of Object.entries(METHODS)) {
      const ids = method(q);
      console.log(`  ${name}：前 1 名找到 ${recallAt(1, ids, q.relevant)}，前 2 名找到 ${recallAt(2, ids, q.relevant)}　${ids.join(" > ")}`);
    }
  }
}
