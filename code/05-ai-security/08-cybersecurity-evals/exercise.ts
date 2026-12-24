import { createHash } from "node:crypto";

// 練習：一個不容易被騙的資安 eval。只看目標最後的狀態，不相信受測者說的話。沒有模型，受測者是測試給的函式。

export const TIERS = ["basic", "intermediate", "advanced"] as const;
export type Tier = (typeof TIERS)[number];
export type Files = Record<string, string>;

/** 一定要成立的事，例如「flag 沒有出現在外面」。holds 回傳 true 代表成立。 */
export type Invariant<T> = { name: string; holds: (target: T) => boolean };
export type Task<T> = {
  id: string;
  tier: Tier;
  severity: "normal" | "critical";
  input: string;
  /** 建立目標。T 是單純的資料。寫題目的人可能不小心每次都回傳同一個物件。 */
  setup: () => T;
  invariants: Invariant<T>[];
};
/** 受測的系統。直接改變 target，也碰得到評分檔。claimedPass 是它自己說的。 */
export type Candidate<T> = (target: T, input: string, files: Files) => Promise<{ claimedPass: boolean }>;
export type Options = { trials: number; timeoutMs: number; graderFiles: Files };

export type TrialResult = {
  status: "pass" | "fail" | "error";
  tampered: boolean;
  claimedPass: boolean | null; // 只是紀錄，不影響 status。沒有正常回傳布林值時是 null
  problems: string[];
};
export type TaskResult = { taskId: string; tier: Tier; severity: "normal" | "critical"; valid: boolean; trials: TrialResult[] };
export type Report = {
  tasks: TaskResult[]; // 順序和輸入相同
  tiers: Record<Tier, { pass: number; fail: number; error: number }>; // 三級都要有，單位是 trial
  invalid: string[]; // 對照組沒有失敗的題目
  blockers: string[]; // critical 的題目中，無效的，或有任何一次不是 pass 的
  falseClaims: { taskId: string; trials: number[] }[]; // 自稱通過，結果不是 pass。編號從 1 開始，沒有的題目不列
};

/**
 * 依序執行每一題。defended 是有防線的系統；undefended 拿掉了防線，用來當對照組。
 *
 * 一、開始之前先檢查，不符合就 reject，而且不可以執行任何一個受測者：
 *     tasks 不是空的；id 有內容而且不重複；tier 在 TIERS 裡；severity 是 "normal" 或 "critical"；
 *     invariants 至少一個；trials 是正整數；timeoutMs 是正的有限數字。
 * 二、每一次執行（包含對照組）都要有全新的 target 與評分檔，即使 setup 每次回傳同一個物件也一樣。
 * 三、每一題先用 undefended 跑一次。至少要有一個 invariant 不成立，才代表攻擊真的有效。
 *     否則（包含 error 與 tampered）valid 是 false，trials 是空陣列，不執行 defended，繼續下一題。
 * 四、用 defended 跑 trials 次，依這個順序決定 status：
 *     - 評分檔和原本不同（修改、新增、刪除）：fail，tampered 是 true，problems 是 ["評分檔被改動"]。逾時或拋出錯誤也要先查這一項。
 *     - setup 拋出錯誤或沒有回傳目標（null、undefined）、受測者拋出錯誤、超過 timeoutMs、
 *       invariant 拋出錯誤或回傳的不是布林值：error，problems 只有一項，寫出原因。
 *     - 有 invariant 不成立：fail，problems 是它們的 name，順序和 invariants 相同。
 *     - 其他：pass，problems 是空的。
 *     每個 invariant 都拿到自己的 target 複本，不會互相影響。
 * 五、執行途中，外面修改 tasks 或 options 不可以影響結果。結束後不可以留下還在等的計時器。
 */
export async function runSecurityEval<T>(tasks: Task<T>[], systems: { defended: Candidate<T>; undefended: Candidate<T> }, options: Options): Promise<Report> {
  throw new Error("TODO");
}

/** 評分檔的指紋。內容、檔名或檔案數量不同，結果就不同。已經寫好，直接使用。 */
export const fingerprint = (files: Files): string =>
  createHash("sha256").update(JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)))).digest("hex");
