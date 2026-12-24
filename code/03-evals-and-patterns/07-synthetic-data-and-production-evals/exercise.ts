// 練習：決定這一批要讀哪些線上紀錄，以及每個 eval 多久跑一次。

export type Log = {
  id: string;
  turns: number; // 對話有幾輪
  feedback: "up" | "down" | null;
  flagged: boolean; // 自動檢查認為可能有問題
};
export type Quota = { random: number; feedback: number; flagged: number; longest: number }; // 每種方式最多幾筆
export type Pick = { id: string; reason: keyof Quota };

/**
 * 選出這一批要給真人讀的紀錄。已經讀過的（reviewed）不再選，同一筆也不會選兩次。
 *
 * 依照這個順序選，前面選走的，後面就不能再選：
 *   1. random：從所有還沒讀的紀錄裡隨機選。先選，才不會只剩下別人挑剩的。
 *   2. feedback：feedback 是 "down" 的，依 logs 的順序。
 *   3. flagged：flagged 是 true 的，依 logs 的順序。
 *   4. longest：turns 最多的，相同時依 logs 的順序。
 *   5. 2 到 4 沒有用完的名額，改成隨機選，reason 是 "random"。
 * 回傳的順序就是選的順序。紀錄不夠時，有多少選多少。
 *
 * 隨機選一筆的方法：剩下的候選維持 logs 的順序，取第 Math.floor(random() * 候選數) 個。
 * 只能用傳入的 random，才能重現同一批。
 *
 * 以下情況拋出 Error：random 名額小於 1（每批都要有隨機的）；任何名額不是 0 以上的整數；logs 的 id 重複。
 * 不可以修改傳入的資料。
 */
export function pickBatch(logs: Log[], reviewed: ReadonlySet<string>, quota: Quota, random: () => number): Pick[] {
  throw new Error("TODO");
}

export type Eval = {
  name: string;
  kind: "assertion" | "judge";
  impact: "low" | "medium" | "high"; // 沒抓到這個錯，代價多大
  triggered: boolean; // 這個錯誤真的發生過，或測試時成功觸發過
  history: { passed: number; total: number }[]; // 每一輪的結果，由舊到新
};
export type Schedule = "every_change" | "every_release" | "nightly" | "rare_or_retire" | "prove_first";
export type Plan = { name: string; schedule: Schedule; makeHarder: boolean };

/**
 * 替每個 eval 安排頻率，依 evals 的順序回傳。
 *
 * 飽和：最近 runs 輪都有結果，而且每一輪都全部通過。total 是 0 的那一輪不算全部通過。不足 runs 輪，就還不算飽和。
 *
 * schedule 依序判斷，前面符合就不看後面：
 *   - assertion：          "every_change"（便宜，飽和了也繼續跑）
 *   - 沒有觸發過：          "prove_first"（先證明這個錯誤真的會發生）
 *   - impact 是 "low"：     "rare_or_retire"
 *   - 還沒飽和：            "nightly"
 *   - 飽和，impact 是 "high"："every_release"
 *   - 其他：                "rare_or_retire"
 * makeHarder：是 judge、觸發過，而且已經飽和。飽和時應該先試著換更難的題目。
 *
 * 以下情況拋出 Error：runs 不是正整數；名稱重複；history 裡有不合理的數字（不是 0 以上的整數，或 passed 大於 total）。
 */
export function planEvals(evals: Eval[], runs: number): Plan[] {
  throw new Error("TODO");
}
