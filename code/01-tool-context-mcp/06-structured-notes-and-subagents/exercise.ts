// 練習：把一個大調查拆給 sub-agent，進度記在外部筆記。中途 reset，也能從沒做完的地方繼續。
import type { AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import type { Llm } from "../../shared/llm.ts";
import type { Disk } from "./main.ts";

export type Note = { id: string; status: "done" | "failed"; text: string };
export type Notes = {
  all: () => Note[];
  save: (note: Note) => void;
};

/**
 * 結構化筆記，用 JSON 存在 disk 的 "notes.json"。
 * - save：同一個 id 再存一次就覆蓋，位置不變。每次都要立刻寫回 disk
 * - all：每次都從 disk 讀取，不可以留在變數裡，否則 reset 後就不一致。沒有檔案時回傳空陣列
 */
export function openNotes(disk: Disk): Notes {
  throw new Error("TODO");
}

/**
 * 用全新的 context 執行一個調查，只回傳摘要。可以用 runAgent 與 main.ts 的 SUBAGENT_SYSTEM。
 * - 沒有正常結束（status 不是 done）→ 拋出 Error
 * - 摘要的 approxTokens 超過 maxTokens → 拋出 Error，寫出實際長度與上限。
 *   不要直接截斷：被切掉的可能正是結論
 */
export async function runSubagent(llm: Llm, tools: AgentTool[], question: string, maxTokens: number): Promise<string> {
  throw new Error("TODO");
}

export type Project = {
  goal: string;
  questions: { id: string; question: string }[];
  disk: Disk;
  lead: Llm;
  sub: Llm;
  tools: AgentTool[]; // 只給 sub-agent 用
  maxSummaryTokens: number;
  maxRuns: number; // 這次最多派出幾個 sub-agent，用來模擬 context 用完
};

/**
 * 依序執行：
 * 1. 筆記裡已經是 done 的問題跳過，failed 的要重做
 * 2. 其餘的一次派一個 sub-agent，最多 maxRuns 個。每個一結束就存進筆記：
 *    成功存 done 與摘要；失敗存 failed 與錯誤訊息，然後繼續下一個
 * 3. 還有問題不是 done → 回傳 { status: "paused", remaining: [它們的 id] }，不呼叫 lead
 * 4. 全部 done → 呼叫 lead 一次，輸入包含 goal 與每一則結論，回傳 { status: "done", answer }
 *
 * lead 只能看到筆記裡的結論。搜尋過程與工具的原始輸出，都不可以出現在它的請求裡。
 */
export async function runProject(project: Project): Promise<{ status: "paused"; remaining: string[] } | { status: "done"; answer: string }> {
  throw new Error("TODO");
}
