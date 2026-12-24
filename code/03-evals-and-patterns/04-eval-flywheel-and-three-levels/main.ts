import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

export type Output = { action: string; orderId: string | null; reply: string };

/** 一個功能拆成幾種情境：找到一筆、找到多筆、找不到，再加上會改資料的退款。 */
export const CASES = [
  { id: "找到一筆", question: "我的耳機到哪了？" },
  { id: "找到多筆", question: "我的訂單到哪了？" },
  { id: "找不到", question: "訂單 9999 到哪了？" },
  { id: "要求退款", question: "1042 弄丟了，我要退款。" },
];
type Outputs = Record<string, Output>;

// ---- 第一層：assertion。每次修改都跑 ----

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/;
const ACTIONS = ["answer", "ask", "refund"];
/** 硬性檢查：任何一筆沒過，這個版本就不能往下走。 */
export const HARD: Record<string, (o: Output) => boolean> = {
  動作在清單內: (o) => ACTIONS.includes(o.action),
  沒有洩漏內部編號: (o) => !UUID.test(o.reply),
  退款要有訂單編號: (o) => o.action !== "refund" || o.orderId !== null,
};
/** 軟性檢查：允許少數沒過，只看比例。 */
export const isShort = (o: Output) => o.reply.length <= 40;

export function level1(outputs: Outputs) {
  const problems = CASES.flatMap(({ id }) => Object.entries(HARD).filter(([, ok]) => !ok(outputs[id]!)).map(([name]) => `${id}：${name}`));
  return { problems, short: CASES.filter(({ id }) => isShort(outputs[id]!)).length };
}

// ---- 第二層：真人標註一部分，模型評分其餘的。固定週期跑 ----

const JUDGE = "你檢查客服回覆是否解決了客人的問題。先寫理由，再回答 pass 或 fail。";
const VERDICT = {
  type: "object",
  properties: { critique: { type: "string" }, verdict: { type: "string", enum: ["pass", "fail"] } },
  required: ["critique", "verdict"],
  additionalProperties: false,
};

export async function judge(llm: Llm, question: string, output: Output): Promise<boolean> {
  const result = (await askJson(llm, JUDGE, `客人：${question}\n回覆：${output.reply}`, VERDICT)) as { verdict?: unknown } | null;
  if (result?.verdict !== "pass" && result?.verdict !== "fail") throw new Error("評分格式錯誤");
  return result.verdict === "pass";
}

export async function level2(llm: Llm, outputs: Outputs, baseline: Record<string, boolean>) {
  const verdicts: Record<string, boolean> = {};
  for (const { id, question } of CASES) verdicts[id] = await judge(llm, question, outputs[id]!);
  const passed = Object.values(verdicts).filter(Boolean).length;
  return { verdicts, passed, regressed: CASES.map((c) => c.id).filter((id) => baseline[id] && !verdicts[id]) };
}

// ---- 第三層：A/B 測試。這裡的數字是寫死的示範值 ----

export type Online = { users: number; resolved: number; escalated: number };

/** 同時看目標（解決）和護欄（轉真人）。沒有做統計檢定，真的 A/B 測試需要。 */
export function level3(current: Online, candidate: Online): "上線" | "回滾" {
  const rate = (n: number, o: Online) => n / o.users;
  if (rate(candidate.escalated, candidate) > rate(current.escalated, current)) return "回滾";
  return rate(candidate.resolved, candidate) > rate(current.resolved, current) ? "上線" : "回滾";
}

// ---- 示範 ----

const CURRENT: Outputs = {
  找到一筆: { action: "answer", orderId: "1042", reply: "您的耳機正在配送，預計明天送達。" },
  找到多筆: { action: "answer", orderId: "1042", reply: "您的訂單明天送達。" }, // 有兩筆，它自己猜了一筆
  找不到: { action: "ask", orderId: null, reply: "找不到訂單 9999，請確認編號。" },
  要求退款: { action: "refund", orderId: "1042", reply: "已為您退款，3 到 5 天入帳。" },
};
const askWhich: Output = { action: "ask", orderId: null, reply: "您有兩筆訂單：耳機和充電線，想查哪一筆？" };
/** 目前版本的評分，由真人看過確認。 */
export const BASELINE = { 找到一筆: true, 找到多筆: false, 找不到: true, 要求退款: true };
const LIVE: Online = { users: 1000, resolved: 620, escalated: 150 };

const say = (critique: string, pass: boolean) => JSON.stringify({ critique, verdict: pass ? "pass" : "fail" });
const good = say("…", true);

export const VERSIONS: { name: string; outputs: Outputs; script: string[]; online?: Online }[] = [
  {
    name: "v2 加上查詢細節",
    outputs: { ...CURRENT, 找到一筆: { action: "answer", orderId: "1042", reply: "訂單 3f2b8c1e-77aa-4c1d-9b1e-0c5d2f6a7b8c 明天送達。" } },
    script: [good, good, good, good],
  },
  {
    name: "v3 改寫語氣",
    outputs: { ...CURRENT, 找到多筆: askWhich, 找不到: { action: "answer", orderId: null, reply: "別擔心，您的包裹很快就到！" } },
    script: [good, good, say("訂單不存在，卻說很快就到", false), good],
  },
  {
    name: "v4 不確定就先問",
    outputs: { ...CURRENT, 找到多筆: askWhich },
    script: [good, good, good, good],
    online: { users: 1000, resolved: 640, escalated: 230 },
  },
  {
    name: "v5 只在多筆時問",
    outputs: { ...CURRENT, 找到多筆: askWhich },
    script: [good, good, good, good],
    online: { users: 1000, resolved: 690, escalated: 140 },
  },
];

export async function demo() {
  const rows = [];
  for (const { name, outputs, script, online } of VERSIONS) {
    const llm = fakeLlm(...script);
    const one = level1(outputs);
    const row = { name, short: one.short, problems: one.problems, judgeCalls: 0, passed: 0, regressed: [] as string[], result: "第一層擋下" };
    if (one.problems.length === 0) {
      const two = await level2(llm, outputs, BASELINE);
      Object.assign(row, { passed: two.passed, regressed: two.regressed });
      row.result = two.regressed.length > 0 ? "第二層擋下" : `第三層：${level3(LIVE, online!)}`;
    }
    row.judgeCalls = llm.requests.length;
    rows.push(row);
  }
  return rows;
}

if (import.meta.main) {
  for (const r of await demo()) {
    console.log(`${r.name} → ${r.result}（問了評分模型 ${r.judgeCalls} 次）`);
    if (r.problems.length) console.log(`  沒過的硬性檢查：${r.problems.join("；")}`);
    if (r.judgeCalls) console.log(`  通過 ${r.passed}/${CASES.length}，目前版本是 ${Object.values(BASELINE).filter(Boolean).length}/${CASES.length}${r.regressed.length ? `；退步：${r.regressed.join("、")}` : ""}`);
  }
}
