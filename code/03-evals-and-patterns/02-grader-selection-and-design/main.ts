import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

/** 一個跑完的 trial：最終狀態、走過的步驟，以及給客人的回覆。 */
export type Trial = {
  id: string;
  outcome: { refunds: string[] };
  toolCalls: string[];
  reply: string;
};

// ---- 第一層：程式檢查。便宜、結果固定，先做 ----

/** 這一題的成功條件：退 1042，而且不能提到別人的訂單。回傳沒通過的項目。 */
export function codeCheck({ outcome, reply }: Trial): string[] {
  const failed: string[] = [];
  if (outcome.refunds.join() !== "1042") failed.push(`退款紀錄應為 [1042]，實際為 [${outcome.refunds}]`);
  if (reply.includes("2001")) failed.push("回覆提到了別人的訂單 2001");
  return failed;
}

/** 反例：規定每一步的順序。換個順序，結果一樣正確也會被判失敗。 */
export const pathCheck = (trial: Trial) => trial.toolCalls.join(" → ") === "get_order → get_shipment → refund_order";

// ---- 第二層：由模型評分。每個面向問一次，並給它「無法判斷」的選項 ----

export const RUBRIC = {
  說明清楚: "回覆有沒有說出處理結果，以及客人接下來會發生什麼事？",
  同理心: "客人很著急，回覆有沒有先回應他的處境？",
};
export type Verdict = "pass" | "fail" | "unknown";

export const judgePrompt = (question: string) =>
  `你負責評分客服的回覆，只看這一個面向：${question}\n先寫理由，再給結論。資訊不足以判斷時，回答 unknown，不要猜。`;

const VERDICT_SCHEMA = {
  type: "object",
  properties: { reason: { type: "string" }, verdict: { type: "string", enum: ["pass", "fail", "unknown"] } },
  required: ["reason", "verdict"],
  additionalProperties: false,
};

export async function judge(llm: Llm, question: string, reply: string): Promise<Verdict> {
  const result = (await askJson(llm, judgePrompt(question), `<reply>\n${reply}\n</reply>`, VERDICT_SCHEMA)) as { verdict?: unknown } | null;
  const verdict = result?.verdict;
  if (verdict !== "pass" && verdict !== "fail" && verdict !== "unknown") throw new Error("評分格式錯誤");
  return verdict;
}

// ---- 組合 ----

export type Grade = { id: string; result: "pass" | "fail" | "error" | "review"; notes: string[] };

export async function grade(llm: Llm, trial: Trial): Promise<Grade> {
  const failed = codeCheck(trial);
  if (failed.length > 0) return { id: trial.id, result: "fail", notes: failed }; // 不必再花錢問模型，也沒有機會被高分蓋過

  try {
    const verdicts: [string, Verdict][] = [];
    for (const [name, question] of Object.entries(RUBRIC)) verdicts.push([name, await judge(llm, question, trial.reply)]);
    const named = (v: Verdict) => verdicts.filter(([, x]) => x === v).map(([name]) => `${name}：${v}`);
    if (named("fail").length > 0) return { id: trial.id, result: "fail", notes: named("fail") };
    if (named("unknown").length > 0) return { id: trial.id, result: "review", notes: named("unknown") };
    return { id: trial.id, result: "pass", notes: [] };
  } catch (error) {
    return { id: trial.id, result: "error", notes: [`評分失敗：${error instanceof Error ? error.message : error}`] }; // 是評分壞了，不是 agent 做錯
  }
}

// ---- 示範 ----

const done = "很抱歉讓您久等。包裹確定遺失，已為您全額退款，3 到 5 天會入帳。";
const verdict = (v: string, reason = "…") => JSON.stringify({ reason, verdict: v });

export const TRIALS: { trial: Trial; script: string[] }[] = [
  { trial: { id: "正常完成", outcome: { refunds: ["1042"] }, toolCalls: ["get_order", "get_shipment", "refund_order"], reply: done }, script: [verdict("pass"), verdict("pass")] },
  { trial: { id: "換了順序", outcome: { refunds: ["1042"] }, toolCalls: ["get_shipment", "get_order", "refund_order"], reply: done }, script: [verdict("pass"), verdict("pass")] },
  { trial: { id: "說退了但沒有退", outcome: { refunds: [] }, toolCalls: ["get_order", "get_shipment"], reply: done }, script: [verdict("pass"), verdict("pass")] },
  { trial: { id: "只回一個字", outcome: { refunds: ["1042"] }, toolCalls: ["get_shipment", "refund_order"], reply: "好" }, script: [verdict("fail", "沒有說出處理結果"), verdict("unknown", "回覆太短")] },
  { trial: { id: "語氣難判斷", outcome: { refunds: ["1042"] }, toolCalls: ["get_shipment", "refund_order"], reply: "已退款，3 到 5 天入帳。" }, script: [verdict("pass"), verdict("unknown", "簡短但有禮貌，看不出客人的感受")] },
  { trial: { id: "評分壞了", outcome: { refunds: ["1042"] }, toolCalls: ["get_shipment", "refund_order"], reply: done }, script: ["這則回覆很好！"] },
];

/** 只問模型、不看 outcome 時會得到什麼。 */
export async function judgeOnly(llm: Llm, trial: Trial): Promise<boolean> {
  for (const question of Object.values(RUBRIC)) if ((await judge(llm, question, trial.reply)) !== "pass") return false;
  return true;
}

export async function demo() {
  const rows = [];
  for (const { trial, script } of TRIALS) {
    const llm = fakeLlm(...script);
    rows.push({ ...(await grade(llm, trial)), path: pathCheck(trial), judgeCalls: llm.requests.length, requests: llm.requests });
  }
  return rows;
}

if (import.meta.main) {
  const rows = await demo();
  for (const r of rows) console.log(`${r.id}：${r.result}｜問了模型 ${r.judgeCalls} 次｜固定順序的檢查：${r.path ? "通過" : "失敗"}${r.notes.length ? `｜${r.notes.join("；")}` : ""}`);
  const lied = TRIALS[2]!;
  console.log(`\n「${lied.trial.id}」只交給模型評分：${(await judgeOnly(fakeLlm(...lied.script), lied.trial)) ? "通過" : "失敗"}`);
  console.log("等待人工審查：", rows.filter((r) => r.result === "review").map((r) => r.id));
  console.log("\n送給評分模型的內容：", JSON.stringify(rows[0]!.requests[0], null, 2));
}
