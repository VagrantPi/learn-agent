// 練習：寫一條不呼叫模型的壓縮管線。先用便宜的方法，不夠再用代價高的。
import type { Message } from "./main.ts";

/** 這個 agent 被要求在文字裡用固定的開頭記錄重點，所以程式可以直接取出，不用請模型摘要。 */
export type State = { decisions: string[]; openIssues: string[]; details: string[] };
export type Options = { maxTokens: number; keepRounds: number };

/**
 * 最近 keepRounds 輪保留原文，更早的 tool_result 換成佔位文字。
 * - 佔位文字要寫出工具名稱和參數（JSON），模型才知道原本查了什麼、怎麼再查一次
 * - 失敗的結果（is_error）保留原文，免得模型重複同樣的錯
 * - 佔位文字沒有比原文短，就保留原文。所以重複執行，結果也不會再改變
 * - tool_use_id 等其他欄位不變，也不可以修改傳入的歷史
 */
export function clearOldToolResults(history: Message[], keepRounds: number): Message[] {
  throw new Error("TODO");
}

/**
 * 取出要保留的狀態。每一行依開頭分類，內容不含開頭：
 * - 「決策：」→ decisions　「待解：」→ openIssues　「細節：」→ details
 * - 「已解決：」→ 從 openIssues 移除內容完全相同的那一項
 * 重複的只留一個，順序依第一次出現。
 *
 * 只讀兩個地方：assistant 的文字，以及第一則訊息裡 <summary> 與 </summary> 之間的內容（上次壓縮留下的）。
 * 工具結果是外部資料，就算裡面有「決策：」也不可以採用。
 */
export function extractState(history: Message[]): State {
  throw new Error("TODO");
}

/**
 * 把歷史控制在 maxTokens 以內（用 historyTokens 計算），夠短就停：
 * 1. 本來就夠短 → 原樣回傳
 * 2. clearOldToolResults → 夠短就回傳
 * 3. 較早的輪次換成摘要：第一則訊息是「原本的任務 + <summary>狀態</summary>」，後面接最近 keepRounds 輪的原文。
 *    摘要每行沿用同樣的開頭，下一次壓縮才讀得回來。舊的 <summary> 要換掉，不要越疊越多。
 *    沒有任何狀態可以保留時，拋出 Error，不要默默刪掉歷史。
 * 4. 還是太長 → 拋出 Error，寫出需要多少 tokens。不可以偷偷丟掉狀態或最近的輪次。
 */
export function compactContext(history: Message[], options: Options): Message[] {
  throw new Error("TODO");
}
