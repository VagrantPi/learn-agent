// 練習：每個 trial 都從乾淨的環境開始，並找出可疑的題目。先懷疑考卷，再懷疑考生。

/** agent 執行的紀錄。claimsDone 是它自己說有沒有完成。 */
export type Transcript = { steps: string[]; claimsDone: boolean };
export type Task<Env> = {
  id: string;
  /** 建立環境。Env 是單純的資料。寫題目的人可能不小心每次都回傳同一個物件。 */
  setup: () => Env | Promise<Env>;
  /** 直接改變 env，回傳紀錄。trial 從 1 開始。 */
  agent: (env: Env, trial: number) => Promise<Transcript>;
  /** 檢查最後的環境，回傳所有問題。空陣列代表通過。 */
  grade: (env: Env, transcript: Transcript) => string[] | Promise<string[]>;
  /** 參考解答：已知正確的做法，用來證明題目做得出來、grader 沒有寫錯。 */
  reference: (env: Env) => Promise<Transcript>;
};

export type TrialResult = {
  status: "pass" | "fail" | "error";
  problems: string[]; // error 時只有一項，包含錯誤的訊息
  transcript: Transcript | null; // error 時是 null
};
export type Warning =
  | { kind: "reference_failed"; taskId: string } // 參考解答沒有通過，題目或 grader 有問題
  | { kind: "never_passed"; taskId: string } // 參考解答會過，agent 卻一次都沒過
  | { kind: "claim_mismatch"; taskId: string; trials: number[] }; // 它說的和結果不同，要讀 transcript
export type Report = { results: { taskId: string; trials: TrialResult[] }[]; warnings: Warning[] };

/**
 * 依序執行每一題，每題跑 trials 次。results 的順序和 tasks 相同。
 *
 * 一、開始之前先檢查：trials 是正整數、tasks 不是空的、id 沒有重複。不符合就 reject，而且不可以執行任何一題。
 * 二、每一題先用參考解答跑一次。沒有通過，或拋出錯誤：警示 reference_failed，這一題的 trials 是空陣列，不執行 agent，繼續下一題。
 * 三、執行 agent。每次（包含參考解答）都要有全新的環境，即使 setup 每次回傳同一個物件也一樣。
 *     - setup、agent 或 grade 拋出錯誤，或 grade 回傳的不是陣列：這個 trial 是 "error"，繼續下一個。
 *     - grade 回傳空陣列是 "pass"，否則是 "fail"。
 * 四、每一題執行完後檢查，依這個順序加入警示：
 *     - never_passed：沒有任何 pass，而且至少有一個 fail。全部都是 error 時不算，因為還不知道結果。
 *     - claim_mismatch：claimsDone 和「有沒有通過」不同的 trial，列出編號（從 1 開始）。error 的不算。
 * 回傳的 transcript 與 problems 要是當下的複本，agent 或 grader 之後再改同一個物件也不受影響。
 */
export async function runSuite<Env>(tasks: Task<Env>[], trials: number): Promise<Report> {
  throw new Error("TODO");
}
