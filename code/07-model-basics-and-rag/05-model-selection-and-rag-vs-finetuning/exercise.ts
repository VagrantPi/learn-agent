// 練習：給定一個需求，建議做法、說清楚為什麼不用其他做法，並列出要先補齊什麼。

export type Method = "prompt" | "retrieval" | "fine-tuning";
export type Need = {
  gap: "facts" | "behavior" | "both"; // 缺少事實 | 知道了還是做不好 | 兩者都有
  knowledge: {
    tokens: number; // 回答需要的文件總長度
    updatesPerMonth: number; // 文件一個月更新幾次
    perUserAccess: boolean; // 不同使用者能看的內容不同
  };
  promptTried: boolean; // 試過清楚的 prompt 加範例，還是不夠好
  specChangesPerMonth: number; // 輸出的規格一個月改幾次
  examples: number; // 真人檢查過的好例子
  evalCases: number; // 沒有拿來訓練的測試題
  mayTrainOnData: boolean; // 合約允許用這些資料訓練
};
export type Limits = {
  promptTokens: number; // 文件不超過這個長度，就整份放進 prompt
  minExamples: number;
  minEvalCases: number;
  maxSpecChanges: number; // 可以是 0
};
export type Reason =
  | "no-missing-facts" | "fits-in-prompt" // 不用檢索的理由
  | "only-facts-missing" | "facts-change" | "needs-access-control" // 以下是不要微調的理由
  | "prompt-not-tried" | "spec-changing" | "training-not-allowed" | "too-few-examples" | "too-few-evals";
export type Advice = {
  steps: Method[]; // 要做的，依 prompt、retrieval、fine-tuning 的順序
  rejected: { method: Method; reasons: Reason[] }[]; // 不做的，一樣依這個順序
  missing: { what: "eval-cases" | "examples"; short: number }[]; // 還差幾題、幾個
};

/**
 * 一、檢查，不符合就拋出錯誤：所有數字都是 0 以上的整數，其中 promptTokens、minExamples、minEvalCases 至少是 1；
 *     gap 是 "facts" 或 "both" 時，knowledge.tokens 不可以是 0（說缺少事實，卻沒有文件可以查）。
 * 二、prompt 一定要做，而且是第一步。
 * 三、檢索：
 *     gap 是 "behavior" → 不做，"no-missing-facts"。
 *     文件不超過 promptTokens，而且不分使用者 → 不做，"fits-in-prompt"。其他情況都要做。
 * 四、微調：依下面的順序，列出全部成立的理由。一個都沒有才做。
 *     只在 gap 是 "facts" 時檢查："only-facts-missing"（一定成立）、"facts-change"（每月更新超過 0 次）、
 *     "needs-access-control"（要分使用者）。
 *     任何 gap 都檢查："prompt-not-tried"、"spec-changing"（超過 maxSpecChanges）、"training-not-allowed"、
 *     "too-few-examples"、"too-few-evals"（少於下限）。
 * 五、missing：測試題不夠就列出 "eval-cases"，不管用哪一種做法。
 *     好例子不夠，而且微調的理由只剩下數量不足（examples、evals）時，才列出 "examples"。
 *     微調還有別的理由不能做時，不可以叫人去收集例子。順序是 eval-cases、examples。
 * 六、不可以修改輸入。每次回傳新的物件，呼叫端改了也不影響下一次。
 */
export function advise(need: Need, limits: Limits): Advice {
  throw new Error("TODO");
}
