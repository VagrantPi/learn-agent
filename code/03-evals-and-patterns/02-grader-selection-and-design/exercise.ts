// 練習：把程式檢查和模型評分組合起來，而且壞掉的評分不會變成漂亮的分數。

export type Trial = {
  id: string;
  outcome: Record<string, unknown>; // 結束時的環境狀態
  toolCalls: { name: string; input: unknown }[];
  reply: string;
};
/** 一項硬性檢查。check 回傳 true 才算通過，也可能拋出錯誤。 */
export type HardCheck = { name: string; check: (trial: Trial) => boolean };
/** 一個由模型評分的面向。judge 的回傳值是模型產生的，格式不可信；它也可能拋出錯誤。 */
export type Dimension = { name: string; weight: number; judge: (trial: Trial) => Promise<unknown> };
/** judge 應該回傳的格式。score 是 1 到 5 的整數，或 "unknown"；confidence 是 0 到 1。 */
export type Judgement = { score: number | "unknown"; confidence: number };

export type Config = {
  checks: HardCheck[];
  dimensions: Dimension[];
  minScore: number; // 加權平均至少要多少，1 到 5
  minConfidence: number; // 信心低於這個值，就要真人看一次，0 到 1
  sampled: ReadonlySet<string>; // 抽樣檢查的 trial id，不管結果如何都要真人看
};
export type Grade = {
  trial: Trial; // 給審查的人看的複本
  verdict: "pass" | "fail" | "unknown" | "error";
  score: number | null; // 加權平均。沒有算出來時是 null
  problems: string[]; // 沒通過或出錯的檢查與面向的名稱，依設定的順序
  needsHumanReview: boolean;
};

/** 建立一項檢查：outcome 裡，expected 列出的每個欄位都要相等（包含巢狀內容）。其他欄位不管。 */
export function outcomeHas(name: string, expected: Record<string, unknown>): HardCheck {
  throw new Error("TODO");
}

/** 建立一項檢查：names 裡的工具都用過。不管順序、次數，也不管有沒有用其他工具。 */
export function usedTools(name: string, names: string[]): HardCheck {
  throw new Error("TODO");
}

/**
 * 替一個 trial 評分。
 *
 * 一、執行所有 checks。check 回傳的不是 true，就是沒通過；拋出錯誤，代表這項檢查壞了。
 *     - 有任何一項沒通過：verdict 是 "fail"，problems 只列出沒通過的。
 *     - 沒有「沒通過」的，但有檢查壞了：verdict 是 "error"，problems 列出壞掉的。
 *     - 以上兩種都不可以呼叫 judge，score 是 null。
 * 二、每個面向呼叫一次 judge。
 *     - 有任何一個拋出錯誤，或回傳的格式不符合 Judgement：verdict 是 "error"，problems 列出這些面向，score 是 null。
 *     - 否則，有任何一個是 "unknown"：verdict 是 "unknown"，problems 列出這些面向，score 是 null。
 *     - 否則算出加權平均，達到 minScore（剛好等於也算）就是 "pass"，不然是 "fail"。problems 是空的。
 *     - 沒有設定任何面向時，通過 checks 就是 "pass"，score 是 null。
 * 三、needsHumanReview：verdict 是 "unknown"、所有面向的格式都正確但有任何一個信心低於 minConfidence，或 trial 在 sampled 裡。
 *     verdict 是 "error" 時要修好評分再重跑，所以只有抽樣到的才是 true。
 *
 * 以下情況直接 reject：checks 與 dimensions 都是空的；weight 不是正整數；minScore 或 minConfidence 不在範圍內。
 * checks 與 judge 可能會改動收到的 trial，不可以影響傳入的 trial、其他檢查，或回傳的複本。
 */
export async function grade(trial: Trial, config: Config): Promise<Grade> {
  throw new Error("TODO");
}
