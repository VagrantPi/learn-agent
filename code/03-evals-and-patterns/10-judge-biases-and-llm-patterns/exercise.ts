// 練習：交換順序比較兩則回答，再檢查結果有沒有偏差的跡象。

export type Candidate = { id: string; model: string; text: string };
/** 正常會回傳 "first"、"second" 或 "tie"。但它來自模型，什麼都可能回傳，也可能拋出錯誤。 */
export type Judge = (first: string, second: string) => Promise<unknown>;
export type Slot = "first" | "second" | "tie";
export type Comparison = {
  result: "win" | "tie_or_inconsistent" | "error";
  winnerId: string | null; // 只有 win 才有
  needsHuman: boolean;
  picks: Slot[]; // 有效的原始回答，依呼叫的順序
};

/**
 * 先問 (a, b)，再問 (b, a)。只把文字交給 judge，不可以讓它看到 id 或 model。
 *
 * - 兩次選到同一個候選：result 是 "win"，不需要真人。
 * - 兩次都是 "tie"：result 是 "tie_or_inconsistent"，不需要真人。
 * - 其他組合（選到不同的候選，或只有一次平手）：result 是 "tie_or_inconsistent"，needsHuman 是 true。
 * - 任何一次拋出錯誤，或回傳三種以外的東西：result 是 "error"，needsHuman 是 true。
 *   第一次就壞了，不用再問第二次。大小寫不同（例如 "First"）也算無效。
 *
 * a 和 b 的 id 相同時拋出 Error，而且不可以先呼叫 judge。不可以修改傳入的資料。
 */
export async function comparePair(judge: Judge, a: Candidate, b: Candidate): Promise<Comparison> {
  throw new Error("TODO");
}

export type Warning = "longer_won" | "same_family" | "unknown_family";

/**
 * 找出值得懷疑的跡象，依照下面的順序回傳。families 是「模型名稱 → 家族」。
 *
 * 1. "longer_won"：有勝方，而且勝方的字數超過敗方的 maxRatio 倍（剛好等於不算）。
 *    字數用 [...text].length 計算，emoji 才不會算成兩個字。
 * 2. "same_family"：judge 和任何一個候選屬於同一個家族。
 * 3. "unknown_family"：judge 或任何一個候選不在 families 裡。不知道就要說不知道，不可以當成沒問題。
 *
 * 以下情況拋出 Error：maxRatio 不是大於等於 1 的有限數字；winnerId 不是 null，也不是 a 或 b 的 id。
 */
export function biasWarnings(
  input: { a: Candidate; b: Candidate; winnerId: string | null; judgeModel: string },
  families: Readonly<Record<string, string>>,
  maxRatio: number,
): Warning[] {
  throw new Error("TODO");
}

export type Audit = {
  first: number; // 選了第一則的次數
  second: number;
  inconsistent: number; // 需要真人的 tie_or_inconsistent 有幾題
  errors: number; // error 有幾題
  suspectPosition: boolean;
};

/**
 * 統計整批比較，看 judge 是不是偏好某個位置。
 *
 * first 和 second 只統計沒有出錯的題目，每題有兩個回答。平手不計入。
 * suspectPosition：first 和 second 的差距大於 maxGap。偏好第二則也是偏差。
 *
 * 完全公平的 judge，每題交換後會剛好各選一次 first 和 second，所以差距會接近 0。
 * maxGap 不是 0 以上的整數就拋出 Error。
 */
export function auditPosition(comparisons: Comparison[], maxGap: number): Audit {
  throw new Error("TODO");
}
