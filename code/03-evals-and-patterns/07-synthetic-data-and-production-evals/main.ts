import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

// ---- 還沒有使用者：用維度產生測試的「輸入」 ----

export const DIMENSIONS = {
  功能: ["查物流", "退款"],
  情境: ["一筆訂單", "多筆訂單", "沒有訂單"],
  語氣: ["平靜", "生氣"],
};
export type Tuple = { 功能: string; 情境: string; 語氣: string };

/** 所有組合，再濾掉不可能發生或不想測的。 */
export function tuples(keep: (t: Tuple) => boolean = () => true): Tuple[] {
  return DIMENSIONS.功能.flatMap((功能) => DIMENSIONS.情境.flatMap((情境) => DIMENSIONS.語氣.map((語氣) => ({ 功能, 情境, 語氣 })))).filter(keep);
}

/** 測試資料庫：每位客人有哪些訂單。 */
export const ORDERS: Record<string, string[]> = { c1: ["1042"], c2: ["1043", "1044"], c3: [] };
export type Synthetic = { tuple: Tuple; customerId: string; question: string };

const SCHEMA = {
  type: "object",
  properties: { customerId: { type: "string", enum: Object.keys(ORDERS) }, question: { type: "string" } },
  required: ["customerId", "question"],
  additionalProperties: false,
};

/** 一次只給一個組合。只產生客人說的話，不產生標準答案。 */
export async function toQuestion(llm: Llm, tuple: Tuple): Promise<Synthetic> {
  const system = `你扮演客服的客人，依照組合寫一句話，並選一位符合情境的測試客人。\n客人的訂單：${JSON.stringify(ORDERS)}`;
  const { customerId, question } = (await askJson(llm, system, JSON.stringify(tuple), SCHEMA)) as { customerId: string; question: string };
  return { tuple, customerId, question };
}

/** 這一題真的會走到想測的情境嗎？直接查資料庫，不相信模型說的。 */
export function triggers({ tuple, customerId }: Synthetic): boolean {
  const count = ORDERS[customerId]?.length;
  if (count === undefined) return false;
  return tuple.情境 === (count === 0 ? "沒有訂單" : count === 1 ? "一筆訂單" : "多筆訂單");
}

// ---- 有使用者之後：從線上抽幾筆來讀 ----

export type Log = { id: string; question: string; reply: string; turns: number; feedback: "down" | null; problem: string | null };

/** 30 筆假的線上紀錄。problem 是事後才知道的真相，抽樣時不能看。 */
export const LOGS: Log[] = Array.from({ length: 30 }, (_, i) => {
  const log: Log = { id: `L${i + 1}`, question: "我的訂單到哪了？", reply: "明天送達。", turns: 2 + (i % 3), feedback: null, problem: null };
  if (i % 10 === 4) Object.assign(log, { reply: "請問是哪一筆？請問是哪一筆？", turns: 12, feedback: "down", problem: "一直重複問" });
  if (i % 7 === 2) Object.assign(log, { question: "Where is my order?", problem: "客人用英文，卻用中文回" }); // 沒有人按負評，對話也不長
  return log;
});

/** 固定種子的亂數，讓示範每次結果相同。 */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleRandom(logs: Log[], n: number, random: () => number): Log[] {
  const pool = [...logs];
  return Array.from({ length: Math.min(n, pool.length) }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]!);
}
export const sampleFeedback = (logs: Log[], n: number) => logs.filter((l) => l.feedback === "down").slice(0, n);
export const problemsIn = (logs: Log[]) => [...new Set(logs.map((l) => l.problem).filter((p) => p !== null))];

// ---- 新發現的失敗，變成 CI 的一題 ----

const isEnglish = (text: string) => !/[一-鿿]/.test(text);
/** 能用程式判斷就不用模型，這樣每次修改都跑得起。 */
export const sameLanguage = (question: string, reply: string) => isEnglish(question) === isEnglish(reply);

// ---- 示範 ----

const TO_ASK = tuples((t) => t.語氣 === "生氣" || t.情境 === "沒有訂單");
const SCRIPT = [
  { customerId: "c1", question: "東西到底在哪？等三天了！" },
  { customerId: "c2", question: "我買的東西都沒到，搞什麼！" },
  { customerId: "c1", question: "請問我的訂單到哪了？" }, // 要「沒有訂單」，卻選了有訂單的客人
  { customerId: "c3", question: "我明明有下單，為什麼查不到！" },
  { customerId: "c1", question: "壞的也敢寄，退錢！" },
  { customerId: "c2", question: "其中一個是壞的，退錢！" },
  { customerId: "c3", question: "你好，我想退款。" },
  { customerId: "c3", question: "退錢！不要跟我說查不到！" },
];

export async function demo() {
  const llm = fakeLlm(...SCRIPT.map((s) => JSON.stringify(s)));
  const synthetic: Synthetic[] = [];
  for (const tuple of TO_ASK) synthetic.push(await toQuestion(llm, tuple));

  // 每批最多讀 6 筆，重複 1000 批，看有沒有抽到「用錯語言」
  const target = "客人用英文，卻用中文回";
  const found = (pick: (random: () => number) => Log[]) => Array.from({ length: 1000 }, (_, seed) => problemsIn(pick(seeded(seed))).includes(target)).filter(Boolean).length;
  const feedbackOnly = found(() => sampleFeedback(LOGS, 6));
  const mixed = found((random) => [...sampleFeedback(LOGS, 3), ...sampleRandom(LOGS, 3, random)]);

  const failure = LOGS.find((l) => l.problem === target)!;
  return { all: tuples().length, synthetic, feedbackOnly, mixed, failure, caught: !sameLanguage(failure.question, failure.reply), requests: llm.requests };
}

if (import.meta.main) {
  const { all, synthetic, feedbackOnly, mixed, failure, caught } = await demo();
  console.log(`維度的組合有 ${all} 種，挑了 ${synthetic.length} 種`);
  for (const s of synthetic) console.log(`  ${triggers(s) ? "可用" : "丟掉"}｜${Object.values(s.tuple).join("／")}｜${s.customerId}：${s.question}`);
  console.log(`\n線上有 ${LOGS.length} 筆，每批最多讀 6 筆，試 1000 批：`);
  console.log(`  只看負評（一共只有 ${sampleFeedback(LOGS, 6).length} 筆）：${feedbackOnly} 批發現「用錯語言」`);
  console.log(`  3 筆負評加 3 筆隨機：${mixed} 批發現`);
  console.log(`\n加進 CI 的新題目：「${failure.question}」不可以回「${failure.reply}」→ 檢查${caught ? "抓得到" : "抓不到"}`);
}
