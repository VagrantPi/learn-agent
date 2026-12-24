import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

// ---- 一套客服系統，服務多家商店（租戶）。每家的退貨規定不同 ----

export const DOCS: Record<string, Record<string, string>> = {
  "shop-a": { "a-returns": "收到商品後 30 天內可以退貨。" },
  "shop-b": { "b-returns": "收到商品後 7 天內可以退貨。" },
};
export type Ask = { tenantId: string; model: string; promptVersion: string; question: string };
export type Answer = { text: string; sources: string[] };

const SCHEMA = {
  type: "object",
  properties: { text: { type: "string" }, sources: { type: "array", items: { type: "string" } } },
  required: ["text", "sources"],
  additionalProperties: false,
};

export async function answer(llm: Llm, ask: Ask): Promise<Answer> {
  const system = `只根據以下文件回答，並列出用到的文件代號。\n${JSON.stringify(DOCS[ask.tenantId])}`;
  return (await askJson(llm, system, ask.question, SCHEMA)) as Answer;
}

// ---- 快取：差別只在 key 放了什麼 ----

const normalize = (text: string) => text.trim().replace(/\s+/g, " ");
/** 反例：只看問題。不同商店、不同版本會共用同一格。 */
export const badKey = (ask: Ask) => normalize(ask.question);
/** 會改變答案的東西，全部放進去。用 JSON 陣列，欄位之間不會黏在一起。 */
export const goodKey = (ask: Ask) => JSON.stringify([ask.tenantId, ask.model, ask.promptVersion, normalize(ask.question)]);

export type Entry = { answer: Answer; storedAt: number };
export type Served = { answer: Answer; hit: boolean; storedAt: number };

export async function cached(llm: Llm, store: Map<string, Entry>, keyOf: (ask: Ask) => string, ask: Ask, now: number, ttlMs: number): Promise<Served> {
  const key = keyOf(ask);
  const entry = store.get(key);
  if (entry && now - entry.storedAt < ttlMs) return { answer: structuredClone(entry.answer), hit: true, storedAt: entry.storedAt };
  const fresh = await answer(llm, ask);
  store.set(key, { answer: structuredClone(fresh), storedAt: now });
  return { answer: fresh, hit: false, storedAt: now };
}

// ---- 語意快取為什麼危險：用「共用多少個字」粗略代替語意相似度 ----

export function similarity(a: string, b: string): number {
  const left = new Set(a), right = new Set(b);
  const shared = [...left].filter((c) => right.has(c)).length;
  return shared / new Set([...left, ...right]).size;
}

// ---- 防禦性 UX：回給前端的不只是文字，還有「可以多相信它」 ----

export type View = { status: "answered" | "unverified" | "degraded"; text: string; sources: string[]; asOf: number | null; actions: string[] };

export async function view(tenantId: string, get: () => Promise<Served>): Promise<View> {
  try {
    const { answer: { text, sources }, storedAt } = await get();
    const known = sources.filter((id) => DOCS[tenantId]?.[id] !== undefined); // 模型列出的來源，由程式確認真的存在
    if (known.length === 0) return { status: "unverified", text, sources: [], asOf: storedAt, actions: ["找真人確認", "關閉"] };
    return { status: "answered", text, sources: known, asOf: storedAt, actions: ["查看來源", "回答有誤", "關閉"] };
  } catch {
    return { status: "degraded", text: "目前無法自動回答。你可以查看退貨說明，或聯絡真人客服。", sources: [], asOf: null, actions: ["查看退貨說明", "聯絡真人"] };
  }
}

// ---- 示範 ----

const DAY = 24 * 60 * 60 * 1000;
const A = '{"text":"30 天內可以退貨。","sources":["a-returns"]}';
const B = '{"text":"7 天內可以退貨。","sources":["b-returns"]}';
const base: Ask = { tenantId: "shop-a", model: "model-1", promptVersion: "v1", question: "幾天內可以退貨？" };

export async function demo() {
  const steps: [string, Ask, number][] = [
    ["A 店第一次問", base, 0],
    ["A 店再問一次（多了空白）", { ...base, question: " 幾天內可以退貨？ " }, 1000],
    ["B 店問同一句", { ...base, tenantId: "shop-b" }, 2000],
    ["A 店換了新 prompt", { ...base, promptVersion: "v2" }, 3000],
    ["剛好過了一天", base, DAY],
  ];
  const run = async (llm: Llm, keyOf: (ask: Ask) => string) => {
    const store = new Map<string, Entry>();
    const results: (Served & { label: string })[] = [];
    for (const [label, ask, now] of steps) results.push({ label, ...(await cached(llm, store, keyOf, ask, now, DAY)) });
    return results;
  };
  const badLlm = fakeLlm(A, A), goodLlm = fakeLlm(A, B, A, A);
  const bad = await run(badLlm, badKey);
  const good = await run(goodLlm, goodKey);

  const views = {
    answered: await view("shop-a", async () => good[0]!),
    unverified: await view("shop-a", async () => ({ answer: { text: "90 天內都可以。", sources: ["a-vip"] }, hit: false, storedAt: 0 })),
    degraded: await view("shop-a", async () => { throw new Error("逾時"); }),
  };
  return { bad, good, calls: { bad: badLlm.requests.length, good: goodLlm.requests.length }, views, request: goodLlm.requests[0]! };
}

export const PAIRS = {
  different: ["訂單 1042 退款了嗎？", "訂單 1043 退款了嗎？"],
  same: ["幾天內可以退貨？", "退貨期限是多久？"],
} as const;

if (import.meta.main) {
  const { bad, good, calls, views } = await demo();
  for (const [name, rows, count] of [["只用問題當 key", bad, calls.bad], ["完整的 key", good, calls.good]] as const) {
    console.log(`${name}（呼叫模型 ${count} 次）`);
    for (const r of rows) console.log(`  ${r.hit ? "命中" : "沒中"}｜${r.label} → ${r.answer.text}`);
  }
  console.log("\n用相似度當 key 會怎樣？");
  console.log(`  不同訂單：${similarity(...PAIRS.different).toFixed(2)}｜${PAIRS.different.join(" / ")}`);
  console.log(`  同一個意思：${similarity(...PAIRS.same).toFixed(2)}｜${PAIRS.same.join(" / ")}`);
  console.log("\n回給前端的三種狀態");
  for (const v of Object.values(views)) console.log(`  ${JSON.stringify(v)}`);
}
