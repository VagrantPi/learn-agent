import type { Articles, Task } from "./main.ts";

// 練習：main.ts 有兩個弱點。計畫可能漏掉文章；一個 worker 失敗，全部都白做。

/**
 * 找出計畫漏掉的文章：內容符合 pattern，卻沒有對應的任務。
 * 依文章原本的順序回傳名稱。
 */
export function missedArticles(articles: Articles, tasks: Task[], pattern: RegExp): string[] {
  throw new Error("TODO");
}

export type Outcome<R> = {
  done: { task: Task; result: R }[];
  failed: { task: Task; error: string }[];
};

/**
 * 執行所有任務，每個最多試 maxAttempts 次。
 * 成功的放進 done，試完仍失敗的放進 failed，並附上最後一次的錯誤訊息。
 * 兩個清單都依照任務原本的順序。任何任務失敗，都不能影響其他任務。
 */
export async function runWorkers<R>(tasks: Task[], worker: (task: Task) => Promise<R>, maxAttempts = 2): Promise<Outcome<R>> {
  throw new Error("TODO");
}
