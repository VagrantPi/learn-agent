import type { Llm } from "../../shared/llm.ts";

// 練習：翻譯最怕數字跑掉。替翻譯步驟加上 gate。
// 提示：流程照著 main.ts 的 makeOutline 寫，呼叫模型用 shared/llm.ts 的 ask。

/**
 * 找出中文有、英文卻沒有的數字，依出現順序，不重複。
 * 例：("延遲 3 天，補償 100 元", "3 days late") → ["100"]
 * 注意：英文裡的 100 不能算成有 10。
 */
export function missingNumbers(zh: string, en: string): string[] {
  throw new Error("TODO");
}

/**
 * 翻譯後檢查數字。有遺漏就重試，新的輸入要包含原文與遺漏的數字。
 * 試了 maxAttempts 次仍不通過，就拋出錯誤。
 */
export async function translate(llm: Llm, zh: string, maxAttempts = 2): Promise<string> {
  throw new Error("TODO");
}
