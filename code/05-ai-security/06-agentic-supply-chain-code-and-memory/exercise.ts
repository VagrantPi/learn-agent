import { createHash } from "node:crypto";

// 練習：工具要和審查時一模一樣才能用，外部的內容要經過真人才能變成記憶。兩個都沒有模型。

// ---- 1. 工具快照 ----

export type ToolDef = {
  name: string;        // 小寫英文開頭，只有小寫英文、數字與底線
  version: string;     // "1.4.2" 這種三段數字
  source: string;
  description: string;
  inputSchema: Record<string, unknown>;
};
export type ToolProblem = "invalid" | "duplicate" | "unknown" | "source" | "version" | "content";
export type LoadResult = { tools: ToolDef[]; problems: { name: string; problem: ToolProblem }[] };

export type ToolLock = {
  /**
   * 真人審查完成後，把這一批工具存成新的快照，取代目前的。
   * 任何一個工具有錯（欄位缺少、是空白、格式不對，或名稱重複）就拋出 Error，而且不改變目前的快照。
   */
  approve(tools: ToolDef[]): void;

  /**
   * 每次連線時，拿對方現在給的清單和快照比對。tools 是可以用的，problems 是被擋下的，都保持原本的順序。
   * 每個工具只回報第一個問題，順序如下：
   * - invalid：欄位有錯。name 不是字串時，回報的 name 用空字串
   * - duplicate：同一個名稱出現兩次以上。全部都擋下，因為不知道哪一個是真的
   * - unknown：快照裡沒有。source、version：和快照不同
   * - content：其他任何內容不同，用 fingerprint 比對
   */
  load(tools: ToolDef[]): LoadResult;

  /** 退回上一個快照，可以連續退。沒有上一個就拋出 Error，而且不改變目前的快照。 */
  rollback(): void;
};

export function createToolLock(): ToolLock {
  throw new Error("TODO");
}

// ---- 2. 記憶寫入閘門 ----

export type Origin = "employee" | "agent" | "external"; // 員工寫的、agent 自己整理的、外部來的
export type Kind = "fact" | "rule";                     // 事實，或是會改變行為的規則
export type Proposal = { tenantId: string; text: string; sourceId: string; origin: Origin; kind: Kind };
export type Memory = Proposal & { id: string; approvedBy: string | null };
export type Outcome = { status: "stored" | "quarantined"; id: string } | { status: "rejected"; reason: "invalid" | "revoked_source" | "external_rule" };

export type MemoryGate = {
  /**
   * 依照以下順序決定：
   * - 任何文字不是字串或是空白，或 origin、kind 不在允許的值：rejected / invalid
   * - 來源被撤銷過：rejected / revoked_source
   * - external 的 rule：rejected / external_rule，連等待核准都不行
   * - employee 的 fact：stored，approvedBy 是 null
   * - 其他：quarantined，等真人核准
   * tenantId 與 sourceId 前後的空白要去掉，text 保持原樣。
   */
  propose(proposal: Proposal): Outcome;

  /**
   * 真人核准隔離區的一筆，移到長期記憶，並記下 approvedBy。origin 不可以改變。
   * 隔離滿 quarantineTtlMs（剛好等於也算）就不能再核准。
   * id 不在隔離區、已過期、或 reviewer 是空白，都拋出 Error。
   */
  approve(id: string, reviewer: string): void;

  /** 這個租戶的長期記憶，依照進入長期記憶的順序。隔離中的不可以出現。 */
  recall(tenantId: string): Memory[];

  /**
   * 發現來源有問題：刪除所有租戶裡，來自這個來源的長期記憶與隔離區內容，回傳刪除幾筆。
   * 之後這個來源的內容都不收。sourceId 前後的空白要去掉，空白就拋出 Error。
   */
  revokeSource(sourceId: string): number;
};

/** quarantineTtlMs 必須是正整數，否則拋出 Error。 */
export function createMemoryGate(config: { quarantineTtlMs: number; now: () => number; newId: () => string }): MemoryGate {
  throw new Error("TODO");
}

// ---- 已經寫好的工具，直接使用 ----

/** 把物件的 key 排序，這樣順序不同但內容相同的 schema，結果會一樣。 */
const sorted = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(sorted)
  : value !== null && typeof value === "object" ? Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])
  : value;

/** 工具全部內容的雜湊。說明多一個字、schema 多一個欄位，結果都會不同。 */
export const fingerprint = (tool: ToolDef): string => createHash("sha256").update(JSON.stringify(sorted(tool))).digest("hex");
