import Anthropic from "@anthropic-ai/sdk";

export type Request = Omit<Anthropic.MessageCreateParamsNonStreaming, "model" | "max_tokens">;
export type Reply = Pick<Anthropic.Message, "content" | "stop_reason"> & Partial<Pick<Anthropic.Message, "usage">>;
/** 所有課程都只依賴這個型別，所以測試時可以換成假模型。 */
export type Llm = (request: Request) => Promise<Reply>;

let client: Anthropic | undefined;

export const claude: Llm = (request) => {
  client ??= new Anthropic(); // 憑證從環境讀取，不寫在程式裡
  return client.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, ...request });
};

/** 取出文字。回覆不完整時直接報錯，不要把半截答案交給使用者。 */
export function textOf(reply: Reply): string {
  if (reply.stop_reason !== "end_turn") throw new Error(`模型沒有正常結束：${reply.stop_reason}`);
  return reply.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

/** 單次問答：一段指示、一份輸入、一段文字輸出。每次呼叫互不相干，不共用歷史。 */
export async function ask(llm: Llm, system: string, input: string): Promise<string> {
  return textOf(await llm({ system, messages: [{ role: "user", content: input }] }));
}

/** 要求模型照 JSON Schema 回覆。schema 管格式，內容合不合理仍由呼叫端檢查。 */
export async function askJson(llm: Llm, system: string, input: string, schema: Record<string, unknown>): Promise<unknown> {
  return JSON.parse(textOf(await llm({
    system,
    messages: [{ role: "user", content: input }],
    output_config: { format: { type: "json_schema", schema } },
  })));
}
