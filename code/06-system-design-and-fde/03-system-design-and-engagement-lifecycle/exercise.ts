// 練習：上線前的準備度閘門。輸入是一份提案，輸出是能不能上線，以及還缺什麼。沒有模型。

export const AREAS = ["goal", "limits", "alternative", "boundary", "evals", "rollback"] as const;
export type Area = (typeof AREAS)[number];

export type Requirement = { id: string; statement: string; baseline: number; target: number };
export type Action = { name: string; risk: "low" | "high"; needsApproval: boolean; permission: string };
export type Proposal = {
  requirements: Requirement[];
  limits: { p95Ms: number; costMicro: number }; // 每次請求的延遲與費用上限
  alternative: { option: string; whyNot: string }; // 評估過的非 AI 做法，以及為什麼不夠
  actions: Action[]; // agent 能執行的動作，只讀資料的也要列
  evals: { passed: number; total: number; minPassed: number; security: { name: string; passed: boolean }[] };
  rollback: { degrade: string; revert: string; owner: string }; // 降級做法、還原步驟、負責人
};
/** 提案是人填的，任何一項都可能還沒寫。 */
export type Draft = { [K in keyof Proposal]?: Proposal[K] | null };
/** 公司能接受的最高上限。提案自己訂的上限不可以超過它。 */
export type Ceilings = { p95Ms: number; costMicro: number };

export type Gap = { area: Area; code: string; item: string | null; severity: "blocker" | "warning" };
export type Review = {
  ready: boolean; // 一個 blocker 都沒有才是 true
  passedAreas: number; // 沒有 blocker 的 area 有幾個，0 到 6。只供參考，不影響 ready
  gaps: Gap[]; // 依 AREAS 的順序，同一個 area 依下面寫的順序
};

/**
 * 檢查一份提案。不可以因為缺資料就拋出錯誤，要列成缺口。也不可以改到輸入。
 * 「空白」指 undefined、null、空字串，或只有空格。除了特別標示的，全部是 blocker，item 是 null。
 *
 * goal
 *   missing          requirements 沒寫，或是空陣列。
 *   接著依序檢查每一項需求，item 是它的 id（原樣）：
 *   blank_id         id 空白。
 *   duplicate_id     id 去掉頭尾空格後，和前面某一項相同。
 *   blank_statement  statement 空白。
 *   not_measurable   baseline 或 target 不是有限數字，或兩者相同。
 * limits
 *   missing          limits 沒寫。
 *   invalid          item 是 "p95Ms" 或 "costMicro"（依這個順序）。不是正整數。
 *   over_ceiling     item 同上。是正整數，但超過 ceilings。剛好相同可以。
 * alternative
 *   missing          alternative 沒寫，或 option、whyNot 任何一個空白。只列一次。
 * boundary
 *   missing          actions 沒寫。空陣列則是 warning "no_actions"，請對方確認真的沒有動作。
 *   接著依序檢查每一個動作，item 是它的 name：
 *   no_approval      risk 不是 "low"，而且 needsApproval 不是 true。沒寫或寫錯的 risk 都當成高風險。
 *   no_permission    permission 空白。
 * evals
 *   missing          evals 沒寫。
 *   invalid          passed、total、minPassed 不是整數、total 小於 1、passed 不在 0 到 total，或 minPassed 不在 1 到 total。
 *   below_threshold  數字都合法，但 passed 小於 minPassed。
 *   no_security      security 沒寫，或是空陣列。
 *   security_failed  item 是檢查的 name，依順序列出每一個 passed 不是 true 的。
 * rollback
 *   missing          rollback 沒寫。
 *   blank            item 是 "degrade"、"revert" 或 "owner"（依這個順序），內容空白。
 */
export function reviewReadiness(proposal: Draft, ceilings: Ceilings): Review {
  throw new Error("TODO");
}
