import type { Llm, Reply, Request } from "../../shared/llm.ts";
import { fakeLlm } from "../../shared/fake.ts";

// 把一句話變成請假單。三層檢查：約定格式、供應商約束、後端自己驗證。
// 模型是照劇本回覆的，沒有真的約束解碼。劇本的內容是我們編的。

export type Leave = { type: "annual" | "sick" | "personal"; startDate: string; endDate: string; hours: number };
export const SCHEMA = {
  type: "object",
  properties: {
    type: { type: "string", enum: ["annual", "sick", "personal"] },
    startDate: { type: "string", format: "date" },
    endDate: { type: "string", format: "date" },
    hours: { type: "number", description: "請假總時數，大於 0" },
  },
  required: ["type", "startDate", "endDate", "hours"],
  additionalProperties: false,
};

type Step = { text: string; stop?: Reply["stop_reason"] };
/** shared/fake.ts 只會回 end_turn。這裡包一層，才能模擬被截斷與拒絕。 */
export function scripted(...steps: Step[]): Llm & { requests: Request[] } {
  const llm = fakeLlm(...steps.map((s) => s.text));
  const wrapped: Llm = async (request) => {
    const reply = await llm(request);
    return { ...reply, stop_reason: steps[llm.requests.length - 1]!.stop ?? "end_turn" };
  };
  return Object.assign(wrapped, { requests: llm.requests });
}

/** 格式：欄位齊全、型別正確、沒有多的欄位。一次回報全部的問題。 */
export function formatErrors(value: unknown): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return ["最外層要是一個物件"];
  const v = value as Record<string, unknown>;
  const errors = SCHEMA.required.filter((key) => !Object.hasOwn(v, key)).map((key) => `缺少欄位 ${key}`);
  errors.push(...Object.keys(v).filter((key) => !Object.hasOwn(SCHEMA.properties, key)).map((key) => `多了欄位 ${key}`));
  const kinds = SCHEMA.properties.type.enum;
  if (Object.hasOwn(v, "type") && !kinds.includes(v.type as string)) errors.push(`type 只能是 ${kinds.join("、")}`);
  for (const key of ["startDate", "endDate"]) {
    if (Object.hasOwn(v, key) && !/^\d{4}-\d{2}-\d{2}$/.test(String(v[key]))) errors.push(`${key} 要寫成 YYYY-MM-DD`);
  }
  if (Object.hasOwn(v, "hours") && typeof v.hours !== "number") errors.push("hours 要是數字");
  return errors;
}

/** 業務規則：格式都對，但合不合理。YYYY-MM-DD 可以直接當字串比大小。 */
export const ruleErrors = (leave: Leave): string[] => [
  ...(leave.endDate < leave.startDate ? [`結束日 ${leave.endDate} 早於開始日 ${leave.startDate}`] : []),
  ...(leave.hours <= 0 ? [`時數是 ${leave.hours}，要大於 0`] : []),
];

export type Outcome =
  | { status: "ok"; value: Leave; calls: number }
  | { status: "truncated" | "refused" | "needs_human"; errors: string[]; calls: number };

const parse = (text: string): { value?: unknown; errors: string[] } => {
  try {
    const value: unknown = JSON.parse(text);
    return { value, errors: formatErrors(value) };
  } catch {
    return { errors: ["不是合法的 JSON。只輸出 JSON 本身，不要加 Markdown 或說明"] };
  }
};

/** strict 決定要不要用供應商的 structured outputs。maxRetries 是第一次之後，最多再問幾次。 */
export async function extract(llm: Llm, input: string, { strict = true, maxRetries = 1 } = {}): Promise<Outcome> {
  const messages: Request["messages"] = [{ role: "user", content: input }];
  for (let calls = 1; ; calls++) {
    const reply = await llm({
      system: `把請假訊息轉成 JSON，欄位是 ${SCHEMA.required.join("、")}。`,
      messages,
      ...(strict && { output_config: { format: { type: "json_schema" as const, schema: SCHEMA } } }),
    });
    // 先看為什麼停下來，再決定要不要解析
    if (reply.stop_reason === "refusal") return { status: "refused", errors: ["模型拒絕回答"], calls };
    if (reply.stop_reason !== "end_turn") return { status: "truncated", errors: [`沒有正常結束：${reply.stop_reason}`], calls };

    const text = reply.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const { value, errors } = parse(text);
    if (errors.length === 0) {
      const broken = ruleErrors(value as Leave);
      // 內容不合理時不重問：模型可能為了通過檢查，編出一個看起來合理的日期
      return broken.length === 0 ? { status: "ok", value: value as Leave, calls } : { status: "needs_human", errors: broken, calls };
    }
    if (calls > maxRetries) return { status: "needs_human", errors, calls };
    messages.push({ role: "assistant", content: text }, { role: "user", content: `格式不對，請修正後重新輸出完整的 JSON：\n- ${errors.join("\n- ")}` });
  }
}

const GOOD = '{"type":"annual","startDate":"2027-03-08","endDate":"2027-03-10","hours":24}';
const INPUT = "我 2027/3/8 到 3/10 要請特休，共 24 小時";
export const CASES: { title: string; input: string; strict: boolean; steps: Step[] }[] = [
  { title: "一次就成功", input: INPUT, strict: true, steps: [{ text: GOOD }] },
  { title: "只靠 prompt，第一次包了 Markdown", input: INPUT, strict: false, steps: [{ text: `\`\`\`json\n${GOOD}\n\`\`\`` }, { text: GOOD }] },
  { title: "寫到一半就用完 max_tokens", input: INPUT, strict: true, steps: [{ text: '{"type":"annual","startDate":"2027-03-0', stop: "max_tokens" }] },
  {
    title: "格式全對，日期卻顛倒", input: "我 3/10 到 3/8 要請特休", strict: true,
    steps: [{ text: '{"type":"annual","startDate":"2027-03-10","endDate":"2027-03-08","hours":-24}' }],
  },
];

if (import.meta.main) {
  for (const { title, input, strict, steps } of CASES) {
    const llm = scripted(...steps);
    const outcome = await extract(llm, input, { strict });
    console.log(`${title}\n  呼叫 ${outcome.calls} 次 → ${outcome.status}`);
    console.log(outcome.status === "ok" ? `  ${JSON.stringify(outcome.value)}` : `  ${outcome.errors.join("；")}`);
    const last = llm.requests.at(-1)!.messages;
    if (last.length > 1) console.log("  第二次請求的 messages：", JSON.stringify(last, null, 2));
  }
}
