// 練習：做一個調度者，讓三個角色各做各的，而且沒有人能替自己蓋章。
import type { Workspace } from "../../shared/workspace.ts";
import type { Sprint } from "./main.ts";

/**
 * 檢查 planner 交出的 sprint 清單，通過就回傳一份新的清單（只留 id 與 goal）。以下情況拋出 Error：
 * - 不是陣列，或是空陣列
 * - 任何一項不是物件，或 id、goal 不是字串、去掉空白後是空的
 * - id 含有英文小寫、數字、- 以外的字元（它會變成檔名）
 * - id 重複
 */
export function acceptPlan(data: unknown): Sprint[] {
  throw new Error("TODO");
}

/** Evaluator 交出的結論。tested 是實際操作過的項目。 */
export type Review = { verdict: "pass" | "fail"; tested: string[]; findings: string[] };

/**
 * 決定這一輪算不算通過。review 來自模型，格式不一定正確。
 * passed 為 true 的條件，全部都要成立：
 * - verdict 是 "pass"
 * - tested 是字串陣列，至少有一項，而且沒有空白的項目
 * - findings 是空陣列
 * passed 為 false 時，feedback 至少要有一項不是空白的說明：
 * - 有 findings，就原樣放進 feedback（去掉空白的項目）
 * - 否則寫出為什麼不算通過
 * passed 為 true 時，feedback 是空陣列。這個函式不拋出錯誤。
 */
export function decideReview(review: unknown): { passed: boolean; feedback: string[] } {
  throw new Error("TODO");
}

/** Evaluator 只拿得到這三個方法，沒有辦法改檔案。 */
export type ReadOnly = Pick<Workspace, "read" | "list" | "exists">;
export type Roles = {
  plan: (request: string) => Promise<unknown>;
  generate: (ws: Workspace, sprint: Sprint, feedback: string[]) => Promise<void>;
  evaluate: (view: ReadOnly, sprint: Sprint) => Promise<unknown>;
};
export type Outcome =
  | { status: "complete"; rounds: Record<string, number> } // 每個 sprint 用了幾輪
  | { status: "needs_human"; sprint: string; feedback: string[]; rounds: Record<string, number> };

/**
 * 1. maxRounds 不是正整數 → 拋出 Error，不呼叫任何角色
 * 2. 執行 plan，用 acceptPlan 檢查。不合格就拋出 Error，不呼叫 generator，也不寫入任何檔案
 *    合格就寫入 spec.json（JSON 陣列），並 commit
 * 3. 依序處理每個 sprint，每一輪：
 *    a. 執行 generate。第一輪的 feedback 是空陣列，之後是上一輪的 feedback
 *    b. 只有 app/ 底下的檔案可以變動。動到其他檔案（修改、新增或刪除），就把那些檔案恢復原狀，
 *       這一輪不通過，不執行 evaluate，feedback 寫出檔名。app/ 的內容保留
 *    c. 執行 evaluate，用 decideReview 判斷
 *    d. generate 或 evaluate 拋出錯誤 → 這一輪不通過，feedback 包含錯誤訊息。b 的檢查仍然要做
 *    e. 不管結果如何，由程式寫入 qa/<sprint id>-<輪數>.json：{ passed, feedback }
 * 4. 通過 → commit，訊息包含 sprint id，再做下一個
 *    用完 maxRounds 輪仍沒通過 → 立刻停止，回傳 needs_human 與最後的 feedback。不 commit，保留現場給真人看
 * 角色拿到的 sprint 要是複本，改了也不影響調度者手上的資料。
 */
export async function runHarness(ws: Workspace, request: string, roles: Roles, maxRounds = 3): Promise<Outcome> {
  throw new Error("TODO");
}
