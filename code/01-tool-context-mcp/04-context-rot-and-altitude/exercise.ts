// 練習：寫一個有預算的 Context Assembler。它決定這次請求的 system prompt 要放什麼。
import type { Rule, Topic } from "./main.ts";

/** kind 代表這個範例示範哪一種行為，例如「符合條件」或「拒絕」。 */
export type Example = { topic: Topic; kind: string; text: string };
/** 輕量識別符：知道有這份文件，但還沒載入內容。 */
export type Ref = { id: string; title: string };
export type Library = {
  rules: Rule[];
  examples: Example[];
  refs: Ref[];
  load: (id: string) => Promise<string>; // 讀取全文，很慢，只在需要時呼叫
};
/** preload：呼叫端已經確定會用到的文件，依重要性排序。 */
export type Task = { topics: Topic[]; preload: string[] };
export type Assembled = { system: string; loaded: string[]; dropped: string[] };

/**
 * 組出 system，內容包含：
 * - 規則：topics 為空的一定要有，其餘只選和任務主題重疊的（可以用 main.ts 的 rulesFor）
 * - 範例：只選主題符合的，同一種 kind 只留第一個，最多 maxExamples 個
 * - 文件索引：每個 ref 都要列出 id 和 title，模型才知道還有什麼可以讀
 * - 預先載入的文件：只對 task.preload 裡的 id 呼叫 load，其他文件一律不載入
 *
 * preload 出現 refs 裡沒有的 id → 拋出 Error，寫出那個 id，而且不可以呼叫 load。
 *
 * 預算：整份 system 的 approxTokens 不可以超過 maxTokens。放不下時依序捨棄：
 * 1. 從最後一個範例開始，一次捨棄一個
 * 2. 範例都捨棄了還是放不下，再從最後一份預先載入的文件開始，退回成只有索引
 * 3. 只剩規則和索引仍然放不下 → 拋出 Error。規則不可以悄悄消失。
 *
 * 回傳：
 * - loaded：內容真的放進 system 的文件 id，依 preload 的順序
 * - dropped：因為預算而捨棄的東西，依捨棄的順序。範例寫 kind，文件寫 id
 */
export async function assembleContext(task: Task, library: Library, maxTokens: number, maxExamples = 2): Promise<Assembled> {
  throw new Error("TODO");
}
