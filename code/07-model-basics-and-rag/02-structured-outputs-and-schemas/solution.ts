// 參考解答。

export type Schema =
  | { type: "object"; properties: Record<string, Schema>; required?: string[]; additionalProperties?: boolean }
  | { type: "array"; items: Schema; maxItems?: number }
  | { type: "string"; enum?: string[] }
  | { type: "number"; minimum?: number; maximum?: number }
  | { type: "boolean" };


export type Reply = { stopReason: string; text: string };
export type Result =
  | { status: "ok"; value: unknown; calls: number }
  | { status: "truncated" | "refused" | "stopped" | "failed" | "needs_review"; errors: string[]; calls: number };
export type Job = {
  schema: Schema;
  maxRetries: number; // 第一次之後，最多再問幾次
  ask: (errors: string[]) => Promise<Reply>; // 第一次收到空陣列，之後收到上一次的全部錯誤
  check?: (value: any) => string[]; // 業務規則，格式正確之後才呼叫
};

const FORBIDDEN = ["__proto__", "constructor", "prototype"];

const typeOf = (value: unknown): string => (value === null ? "null" : Array.isArray(value) ? "array" : typeof value);

export function validate(schema: Schema, value: unknown, path = "$"): string[] {
  const actual = typeOf(value);
  if (actual !== schema.type) return [`${path}：要是 ${schema.type}，收到 ${actual}`];
  if (schema.type === "number") {
    if (!Number.isFinite(value)) return [`${path}：要是有限的 number`];
    const n = value as number;
    if (schema.minimum !== undefined && n < schema.minimum) return [`${path}：不可以小於 ${schema.minimum}`];
    if (schema.maximum !== undefined && n > schema.maximum) return [`${path}：不可以大於 ${schema.maximum}`];
  }
  if (schema.type === "string" && schema.enum && !schema.enum.includes(value as string)) return [`${path}：只能是 ${schema.enum.join("、")}`];
  if (schema.type === "array") {
    const items = value as unknown[];
    const errors = schema.maxItems !== undefined && items.length > schema.maxItems ? [`${path}：最多 ${schema.maxItems} 項，收到 ${items.length} 項`] : [];
    return [...errors, ...items.flatMap((item, i) => validate(schema.items, item, `${path}[${i}]`))];
  }
  if (schema.type === "object") {
    const object = value as Record<string, unknown>;
    const missing = (schema.required ?? []).filter((key) => !Object.hasOwn(object, key)).map((key) => `${path}.${key}：缺少這個必填欄位`);
    return [...missing, ...Object.keys(object).flatMap((key) => {
      const at = `${path}.${key}`;
      if (FORBIDDEN.includes(key)) return [`${at}：不允許這個欄位名稱`];
      if (Object.hasOwn(schema.properties, key)) return validate(schema.properties[key]!, object[key], at);
      return schema.additionalProperties === false ? [`${at}：schema 沒有這個欄位，請移除`] : [];
    })];
  }
  return [];
}

function read(schema: Schema, text: string): { value?: unknown; errors: string[] } {
  try {
    const value: unknown = JSON.parse(text);
    return { value, errors: validate(schema, value) };
  } catch {
    return { errors: ["$：不是合法的 JSON，只輸出 JSON 本身"] };
  }
}

export async function repair({ schema: original, maxRetries, ask, check }: Job): Promise<Result> {
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new Error(`maxRetries 要是 0 以上的整數，收到 ${maxRetries}`);
  const schema = structuredClone(original);
  let errors: string[] = [];
  for (let calls = 1; calls <= maxRetries + 1; calls++) {
    const { stopReason, text } = await ask([...errors]);
    if (stopReason !== "end_turn") {
      const cut = stopReason === "max_tokens" || stopReason === "model_context_window_exceeded";
      return { status: cut ? "truncated" : stopReason === "refusal" ? "refused" : "stopped", errors: [`$：沒有正常結束（${stopReason}）`], calls };
    }
    const result = read(schema, text);
    errors = result.errors;
    if (errors.length > 0) continue;
    const broken = check?.(structuredClone(result.value)) ?? [];
    return broken.length > 0 ? { status: "needs_review", errors: [...broken], calls } : { status: "ok", value: result.value, calls };
  }
  return { status: "failed", errors, calls: maxRetries + 1 };
}
