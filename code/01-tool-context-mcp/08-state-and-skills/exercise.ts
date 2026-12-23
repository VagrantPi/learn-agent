// 練習：做一個中斷後能接續的批次匯入，再做一個只收驗證過的程式的 skill 庫。
import type { Workspace } from "../../shared/workspace.ts";

export type Lead = { id: string; email: string };
export type ImportJob = {
  ws: Workspace;
  fetchLeads: () => Promise<Lead[]>; // 很慢，成功過一次就不要再呼叫
  send: (lead: Lead) => Promise<void>; // 送到 CRM。重複送同一筆，會建立重複的資料
};

/**
 * 把所有 lead 送到 CRM，中途失敗後再執行一次，要能從中斷的地方繼續。
 * - 第一次把 fetchLeads 的結果存到 workspace/leads.json，之後都讀這個檔案
 * - 每成功送出一筆，就立刻把 id 記到 workspace/sent.json，已經在裡面的不要再送
 * - send 失敗時，讓錯誤往外拋。先前的進度要留著，失敗的那一筆不可以記成已送出
 * - 依 leads.json 的順序，一次送一筆
 * 回傳這次送出的筆數，以及全部的筆數。
 */
export async function resumableImport(job: ImportJob): Promise<{ sent: number; total: number }> {
  throw new Error("TODO");
}

export type SkillDraft<I, O> = {
  name: string;
  description: string;
  run: (input: I) => O;
  examples: { input: I; output: O }[]; // 存入前用來驗證
};
export type SkillLibrary = {
  save: <I, O>(draft: SkillDraft<I, O>) => void;
  index: () => string;
  use: (name: string, input: unknown) => unknown;
};

/**
 * Skill 庫：
 * - save：符合以下條件才存入，否則拋出 Error，說明哪裡不符合
 *   - name 只能有小寫英文、數字與底線，而且開頭是英文
 *   - description 不可以空白，也不可以換行（會破壞索引的格式）
 *   - 至少一個範例，而且每個範例的實際輸出都和 output 相同（用 node:util 的 isDeepStrictEqual）
 *   - 同名的 skill 可以更新，但新版也要通過「舊版所有的範例」。通過後，新舊範例都要保留
 * - index：每個 skill 一行「- name：description」，依 name 排序，不可以包含範例內容。沒有 skill 時回傳空字串
 * - use：執行 skill。找不到時拋出 Error，並列出可用的名稱
 */
export function createSkillLibrary(): SkillLibrary {
  throw new Error("TODO");
}
