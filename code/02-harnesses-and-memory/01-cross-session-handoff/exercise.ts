// 練習：把交接協議寫成程式，而不是只寫在 prompt 裡。這樣就算 agent 忘了照做，狀態也不會亂。
import type { Workspace } from "../../shared/workspace.ts";
import type { Feature } from "./main.ts";

/** 實際測試一項功能，不看任何紀錄。 */
export type Check = (ws: Workspace, id: string) => boolean;

export type Briefing = {
  mode: "work" | "repair" | "complete";
  target: Feature | undefined; // 這次要做的唯一一項。complete 時為 undefined
  discarded: string[]; // 上一個 session 沒有提交，已經還原的檔案
  reopened: string[]; // 紀錄說通過，實際上壞掉的功能
  recent: string[]; // 最近 5 個 checkpoint
  progress: string; // 進度檔的內容
};

/**
 * 開工：讓一個什麼都不記得的 session，知道現在的狀況。依序執行：
 * 1. 沒有 feature_list.json 或沒有任何 checkpoint → 拋出 Error，說明要先初始化
 * 2. 有未提交的變更 → 還原到上一個 checkpoint，檔名列在 discarded
 * 3. 實際測試每個 passes 為 true 的功能。壞掉的改回 false 並 commit，id 列在 reopened
 * 4. 決定目標：
 *    - 有 reopened → repair，目標是其中第一個
 *    - 否則還有沒通過的 → work，目標是清單中的第一個
 *    - 全部通過 → complete
 * recent 與 progress 要在以上步驟都做完之後才讀取。檔名與讀寫函式都在 main.ts。
 */
export function openSession(ws: Workspace, check: Check): Briefing {
  throw new Error("TODO");
}

export type Report = { id: string; summary: string; next: string };

/**
 * 收工：確認可以交接，才留下 checkpoint。
 * - summary 或 next 是空白 → 拋出 Error
 * - id 不在清單、該功能實際測試沒過，或弄壞了其他 passes 為 true 的功能 → 拋出 Error，寫出功能的 id
 * - 都通過：把該功能的 passes 改成 true，在進度檔最後加上一行（包含 id、summary、next），然後 commit，訊息要包含 id
 * 拋出錯誤時，不可以改動清單、進度檔，也不可以 commit。
 */
export function closeSession(ws: Workspace, check: Check, report: Report): void {
  throw new Error("TODO");
}

export type Relay = {
  ws: Workspace;
  check: Check;
  /** 一個全新的 session。它只拿得到 briefing，可能拋出錯誤（模擬 context 用完或程式中斷）。 */
  worker: (briefing: Briefing) => Promise<Omit<Report, "id">>;
  maxSessions: number;
};

/**
 * 接力：重複「開工 → worker → 收工」，直到 complete，或已經用掉 maxSessions 個 session。
 * worker 或收工失敗時，記成 failed 並繼續，留下的爛攤子交給下一次開工處理。
 * 回傳 status（全部通過為 complete，否則 paused），以及每個 session 的目標與結果。
 */
export async function runRelay(relay: Relay): Promise<{ status: "complete" | "paused"; sessions: { id: string; outcome: "done" | "failed" }[] }> {
  throw new Error("TODO");
}
