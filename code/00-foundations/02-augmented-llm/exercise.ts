import type { Tool } from "../../shared/tools.ts";

// 練習：做一個 remember 工具，讓模型自己決定要記住什麼。
// 提示：照著 main.ts 的 getOrder 寫，參數檢查用 shared/tools.ts 的 stringField。

/** 名稱是 remember，參數是字串 note。執行時把 note 存進 notes，回傳「已記住」。 */
export function rememberTool(notes: string[]): Tool {
  throw new Error("TODO");
}

/** 沒有筆記時回傳空字串；有筆記時，第一行是「已知的客人資訊：」，之後每行是「- 筆記」。 */
export function notesBlock(notes: string[]): string {
  throw new Error("TODO");
}
