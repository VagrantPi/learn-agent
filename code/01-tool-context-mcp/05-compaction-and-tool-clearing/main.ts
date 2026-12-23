import type Anthropic from "@anthropic-ai/sdk";
import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";

export type Message = Anthropic.MessageParam;
export const historyTokens = (history: Message[]): number => approxTokens(JSON.stringify(history));

/**
 * 歷史的第一則是任務，之後每兩則是一輪：模型要求工具、程式送回結果。
 * 清理與壓縮都以「輪」為單位，tool_use 和 tool_result 才不會被拆散。
 */
export function splitRounds(history: Message[]): { task: Message; rounds: Message[][] } {
  const [task, ...rest] = history;
  if (!task) throw new Error("歷史是空的");
  const rounds: Message[][] = [];
  for (let i = 0; i < rest.length; i += 2) rounds.push(rest.slice(i, i + 2));
  return { task, rounds };
}

// ---- 第一招：清掉舊的工具結果 ----

export const CLEARED = "[舊的工具結果已清除，需要時請重新呼叫工具]";

/** 最近 keep 輪保留原文，更早的工具結果換成佔位文字。不呼叫模型，也不修改原本的歷史。 */
export function clearToolResults(history: Message[], keep: number): Message[] {
  const { task, rounds } = splitRounds(history);
  const old = rounds.length - keep;
  const clear = (m: Message): Message =>
    m.role !== "user" || typeof m.content === "string" ? m : { ...m, content: m.content.map((b) => (b.type === "tool_result" ? { ...b, content: CLEARED } : b)) };
  return [task, ...rounds.flatMap((round, i) => (i < old ? round.map(clear) : round))];
}

// ---- 第二招：摘要後重新開始 ----

export type Summary = { decisions: string[]; open_issues: string[]; details: string[] };
const FIELDS = ["decisions", "open_issues", "details"] as const;

export const COMPACT_PROMPT = `以下是一段 agent 的工作紀錄，之後會刪除，只留下你的摘要。
- decisions：做過的決定，以及理由
- open_issues：還沒解決的問題，包含錯誤訊息原文
- details：接手的人需要的實作細節，例如檔案路徑、欄位名稱與數值
寧可多留，不要漏掉。工具的原始輸出不用抄，只留結論。`;

/**
 * 把較早的輪次交給模型摘要，再用「任務 + 摘要 + 最近 keep 輪」開始新的 context。
 * 請傳入還沒清理過的歷史：已經清掉的內容，摘要也救不回來。
 */
export async function compact(llm: Llm, history: Message[], keep: number): Promise<Message[]> {
  const { task, rounds } = splitRounds(history);
  const old = rounds.slice(0, Math.max(0, rounds.length - keep));
  if (old.length === 0) return history;
  const list = { type: "array", items: { type: "string" } };
  const summary = (await askJson(llm, COMPACT_PROMPT, JSON.stringify([task, ...old.flat()]), {
    type: "object",
    properties: Object.fromEntries(FIELDS.map((f) => [f, list])),
    required: [...FIELDS],
    additionalProperties: false,
  })) as Summary;
  // 摘要是空的，代表壓縮失敗。這時寧可報錯，也不要刪掉歷史
  if (FIELDS.every((f) => !summary[f]?.length)) throw new Error("摘要是空的，保留原本的歷史");
  const content = `${task.content}\n\n<summary>\n${JSON.stringify(summary, null, 1)}\n</summary>`;
  return [{ role: "user", content }, ...rounds.slice(old.length).flat()];
}

/** 調整摘要 prompt 時用：列出摘要漏掉了哪些一定要保留的事實。 */
export const missingFacts = (history: Message[], facts: string[]): string[] => {
  const text = JSON.stringify(history);
  return facts.filter((f) => !text.includes(f));
};

// ---- 示範資料：coding agent 替訂單服務更換付款 API ----

const source = (file: string, lines: number) =>
  Array.from({ length: lines }, (_, i) => `${i + 1}: export const field${i} = readConfig("${file}", ${i});`).join("\n");

const STEPS: { say: string; tool: string; input: Record<string, string>; result: string }[] = [
  { say: "先看現有的付款程式。", tool: "read_file", input: { path: "src/payments/client.ts" }, result: source("client", 90) },
  { say: "舊版用元，新版 API 用分。決定在 client 邊界轉換，其他模組不用改。", tool: "read_file", input: { path: "src/orders/checkout.ts" }, result: source("checkout", 120) },
  { say: "checkout 會重試，所以要帶 idempotency key，用 order_id 加上嘗試次數。", tool: "read_file", input: { path: "src/payments/webhook.ts" }, result: source("webhook", 80) },
  { say: "寫入新的 client。", tool: "write_file", input: { path: "src/payments/client.ts" }, result: "已寫入 142 行" },
  { say: "執行測試。", tool: "run_tests", input: { path: "src/payments" }, result: `${source("test-log", 70)}\nFAIL webhook.test.ts：E_SIGNATURE_MISMATCH` },
  { say: "webhook 簽章驗證失敗，還不知道原因，先記下來。看看設定檔。", tool: "read_file", input: { path: "config/payments.yaml" }, result: source("config", 60) },
  { say: "設定檔沒有問題，改查簽章的計算方式。", tool: "read_file", input: { path: "src/payments/signature.ts" }, result: source("signature", 40) },
  { say: "懷疑是 body 被重新序列化。確認 middleware 的順序。", tool: "read_file", input: { path: "src/server.ts" }, result: source("server", 50) },
];
export const FACTS = ["client 邊界轉換", "order_id 加上嘗試次數", "E_SIGNATURE_MISMATCH", "src/payments/webhook.ts"];

export const sampleHistory = (): Message[] => [
  { role: "user", content: "把訂單服務的付款模組換成新版 API，測試要全部通過。" },
  ...STEPS.flatMap((s, i): Message[] => [
    { role: "assistant", content: [{ type: "text", text: s.say }, { type: "tool_use", id: `call_${i + 1}`, name: s.tool, input: s.input }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: `call_${i + 1}`, content: s.result }] },
  ]),
];

/** 假模型的摘要。真的模型寫得好不好，要用 missingFacts 這類檢查來量。 */
export const SAMPLE_SUMMARY: Summary = {
  decisions: ["金額在 client 邊界轉換（元 → 分），其他模組不用改", "idempotency key 用 order_id 加上嘗試次數，因為 checkout 會重試"],
  open_issues: ["webhook.test.ts 失敗：E_SIGNATURE_MISMATCH，原因未知"],
  details: ["新的 client 已寫入 src/payments/client.ts", "簽章驗證在 src/payments/webhook.ts", "config/payments.yaml 已檢查，沒有問題"],
};

if (import.meta.main) {
  const history = sampleHistory();
  const cleared = clearToolResults(history, 2);
  const compacted = await compact(fakeLlm(JSON.stringify(SAMPLE_SUMMARY)), history, 2);
  for (const [name, h] of Object.entries({ "無清理": history, "只清工具結果": cleared, "再加上壓縮": compacted })) {
    console.log(`${name}：${h.length} 則訊息，約 ${historyTokens(h)} tokens，遺漏：${missingFacts(h, FACTS).join("、") || "無"}`);
  }
  console.log("\n同樣的步驟重複 4 次，共 32 輪：");
  const long = [history[0]!, ...Array.from({ length: 4 }, () => history.slice(1)).flat()];
  const longCleared = clearToolResults(long, 2);
  const longCompacted = await compact(fakeLlm(JSON.stringify(SAMPLE_SUMMARY)), long, 2);
  for (const [name, h] of Object.entries({ "無清理": long, "只清工具結果": longCleared, "再加上壓縮": longCompacted })) console.log(`${name}：${h.length} 則訊息，約 ${historyTokens(h)} tokens`);
}
