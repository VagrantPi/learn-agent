// 三個小實驗：前綴快取省了哪一段時間、兩種批次的差別、記憶體決定能同時服務幾個人。
// 沒有真的 GPU。速度與記憶體都是示範值，時間用「步」計算，每一步每個請求產生一個 token。

/** 讀輸入每毫秒處理幾個 token、寫輸出每個 token 幾毫秒。 */
export const SPEED = { readPerMs: 10, writeMs: 25 };
export function latency({ input, cached, output }: { input: number; cached: number; output: number }) {
  const ttft = (input - cached) / SPEED.readPerMs; // 只有沒存過的部分要重新讀
  return { ttft, total: ttft + (output - 1) * SPEED.writeMs };
}

export type Job = { id: string; tokens: number };
/** 同時排隊的六個請求，回答的長度差很多。 */
export const JOBS: Job[] = [
  { id: "A", tokens: 2 }, { id: "B", tokens: 8 }, { id: "C", tokens: 3 },
  { id: "D", tokens: 2 }, { id: "E", tokens: 3 }, { id: "F", tokens: 2 },
];

/** refill 為 false：整批做完才收下一批。為 true：有人做完，馬上補一個進來。 */
export function serve(jobs: Job[], slots: number, refill: boolean) {
  const queue = jobs.map((job) => ({ ...job }));
  let running: Job[] = [];
  const finishedAt: Record<string, number> = {};
  let step = 0;
  while (queue.length > 0 || running.length > 0) {
    if (refill || running.length === 0) running.push(...queue.splice(0, slots - running.length));
    step++;
    for (const job of running) if (--job.tokens === 0) finishedAt[job.id] = step;
    running = running.filter((job) => job.tokens > 0);
  }
  const produced = jobs.reduce((sum, job) => sum + job.tokens, 0);
  return { finishedAt, steps: step, busyPercent: Math.round((produced / (step * slots)) * 100) };
}

/** 模型本身先佔一塊，剩下的才分給每個請求的 KV cache。單位都是 GB。 */
export function seats({ gpu, weights, reserve, perRequest }: { gpu: number; weights: number; reserve: number; perRequest: number }) {
  return Math.max(0, Math.floor((gpu - weights - reserve) / perRequest));
}

if (import.meta.main) {
  console.log("沒有前綴快取", latency({ input: 4000, cached: 0, output: 200 }));
  console.log("前 3500 個存過", latency({ input: 4000, cached: 3500, output: 200 }));
  console.log("整批進出", serve(JOBS, 3, false));
  console.log("隨到隨補", serve(JOBS, 3, true));
  console.log("16-bit 權重 14 GB，同時", seats({ gpu: 24, weights: 14, reserve: 2, perRequest: 2 }), "個");
  console.log("8-bit 權重 7 GB，同時", seats({ gpu: 24, weights: 7, reserve: 2, perRequest: 2 }), "個");
}
