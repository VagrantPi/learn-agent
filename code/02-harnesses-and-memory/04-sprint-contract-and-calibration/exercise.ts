// 練習：開工前檢查契約，驗收時逐條核對，並量測 evaluator 可不可信。
import type { Contract } from "./main.ts";

/** 這些詞沒有說出看得到什麼，出現在 expected 就退回。 */
export const VAGUE_WORDS = ["正常", "順暢", "流暢", "良好", "適當", "合理", "正確", "沒問題", "好看", "友善"];

/**
 * 檢查契約，回傳所有問題，空陣列代表可以開工。
 * - deliverables 或 criteria 是空的
 * - deliverables 有空白或重複的項目
 * - 任何一條標準的 id、covers、action、expected 去掉空白後是空的
 * - id 重複
 * - covers 不在 deliverables 裡
 * - 有交付項目沒有任何標準（寫出項目名稱）
 * - expected 含有 VAGUE_WORDS。「」裡的文字是畫面上會出現的字，不檢查，例如 顯示「狀態正常」
 * 和某一條標準有關的問題，要寫出它的 id。欄位都是字串，不用檢查型別。不可以修改傳入的契約。
 */
export function checkContract(contract: Contract): string[] {
  throw new Error("TODO");
}

/**
 * 契約談定：有問題就拋出 Error，訊息包含所有問題。
 * 沒問題就回傳一份凍結的複本，每一層都不能再修改。之後改原本的物件，也不影響它；原本的物件不可以被凍結。
 */
export function sealContract(contract: Contract): Readonly<Contract> {
  throw new Error("TODO");
}

/** Evaluator 對一條標準的結論。evidence 寫實際看到什麼。 */
export type Result = { id: string; passed: boolean; evidence: string };

/**
 * 依契約逐條核對，全部通過才算通過。failures 列出原因，每一項都要寫出標準的 id：
 * - 有標準沒有結果
 * - 同一條標準有兩筆以上的結果，不管內容是否相同
 * - 結果的 id 不在契約裡
 * - passed 不是 true
 * - passed 是 true，但 evidence 去掉空白後是空的
 */
export function gradeSprint(contract: Readonly<Contract>, results: Result[]): { passed: boolean; failures: string[] } {
  throw new Error("TODO");
}

export type Sample<T> = { id: string; output: T; human: "pass" | "fail" };
export type Calibration = {
  falseAccepts: string[]; // 真人說 fail，evaluator 說 pass
  falseRejects: string[]; // 真人說 pass，evaluator 說 fail
  errors: string[]; // 拋出錯誤，或回傳 "pass"、"fail" 以外的值
  trusted: boolean;
};

/**
 * 用真人標註過的樣本檢查 evaluator，三個清單都放樣本的 id，依樣本的順序。
 * - 樣本要同時有 pass 與 fail，而且 id 不重複，否則拋出 Error，不執行 evaluator
 * - evaluator 只能拿到 output 的複本。不可以讓它看到 human，也不可以讓它改到樣本
 * - 一個樣本出錯，仍要繼續檢查其他樣本。出錯的不算放行，也不算攔截
 * - trusted：沒有 errors，而且誤放行與誤攔截的數量都不超過上限（剛好等於上限可以）
 */
export async function calibrate<T>(
  samples: Sample<T>[],
  evaluate: (output: T) => Promise<string>,
  limits: { falseAccepts: number; falseRejects: number },
): Promise<Calibration> {
  throw new Error("TODO");
}
