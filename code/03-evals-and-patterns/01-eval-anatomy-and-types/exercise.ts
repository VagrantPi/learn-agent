// 練習：把 trial 的紀錄變成可以做決定的結果，再判斷哪些題目可以畢業、哪些退步了。

export type Trial = { taskId: string; status: "pass" | "fail" | "error" }; // error：harness 出錯，沒有跑完
/** true：是。false：不是。null：有 trial 沒跑完，還說不準。 */
export type Answer = boolean | null;
export type TaskResult = { id: string; passed: number; failed: number; errors: number; passAtK: Answer; passHatK: Answer };
/** 一輪評估的結果。 */
export type RunSummary = { k: number; tasks: TaskResult[] };

/**
 * 整理一輪評估，依 taskIds 的順序回傳每一題的結果。
 *
 * - 每題只看紀錄中的前 k 個 trial，passed、failed、errors 也只算這 k 個。
 * - passAtK（至少一次通過）：有 pass 就是 true；沒有 pass 但有 error 是 null；全部 fail 才是 false。
 * - passHatK（每次都通過）：有 fail 就是 false；沒有 fail 但有 error 是 null；全部 pass 才是 true。
 * - 以下情況拋出 Error：k 不是正整數；taskIds 是空的或有重複；
 *   某一題的 trial 不足 k 個（訊息要包含它的 id）；紀錄裡有 taskIds 以外的題目（訊息要包含它的 id）。
 * - 不可以修改傳入的資料。
 */
export function summarize(taskIds: string[], trials: Trial[], k: number): RunSummary {
  throw new Error("TODO");
}

export type Suites = { capability: string[]; regression: string[] };
export type Rules = {
  runs: number; // 要看最近幾輪
  minPassRate: number; // 這幾輪合計的通過比例至少要多少，大於 0，最多 1
};
export type Review = {
  suites: Suites; // 畢業之後的新分組
  graduated: string[];
  regressed: string[];
  unverified: string[];
};

/**
 * 依最近的結果整理兩組題目。history 由舊到新。回傳的內容不可以和傳入的共用陣列，也不可以修改傳入的資料。
 *
 * - graduated：capability 的題目，最近 runs 輪每一輪都有結果、沒有任何 error，而且合計的通過比例達到 minPassRate（剛好等於也算）。
 *   歷史不足 runs 輪時，沒有題目畢業。畢業的題目從 capability 移除，依原本的順序加到 regression 後面。
 * - regressed：原本就在 regression 的題目，最新一輪有任何 fail。
 * - unverified：原本就在 regression 的題目，最新一輪沒有 fail，但有 error，或根本沒有它的結果。
 * - 以下情況拋出 Error：runs 不是正整數；minPassRate 不在範圍內；同一題出現兩次，不管在同一組還是不同組。
 */
export function review(suites: Suites, history: RunSummary[], rules: Rules): Review {
  throw new Error("TODO");
}
