import type Anthropic from "@anthropic-ai/sdk";
import type { Reply } from "./llm.ts";

export type Tool = {
  spec: Anthropic.Tool;                      // 給模型看的說明書
  run: (input: unknown) => string | Promise<string>; // 由你的程式執行
};

/** 執行模型要求的所有工具。每個 tool_use 都要有對應的 tool_result，失敗也一樣。 */
export async function runTools(reply: Reply, tools: Tool[]): Promise<Anthropic.MessageParam> {
  const calls = reply.content.filter((b) => b.type === "tool_use");
  const content = await Promise.all(
    calls.map(async (call): Promise<Anthropic.ToolResultBlockParam> => {
      const result = { type: "tool_result", tool_use_id: call.id } as const;
      try {
        const tool = tools.find((t) => t.spec.name === call.name);
        if (!tool) throw new Error(`沒有這個工具：${call.name}`);
        return { ...result, content: await tool.run(call.input) };
      } catch (error) {
        return { ...result, content: String(error), is_error: true };
      }
    }),
  );
  return { role: "user", content };
}

/** 模型給的參數是不可信的輸入，使用前先檢查。 */
export function stringField(input: unknown, name: string): string {
  const value = (input as Record<string, unknown> | null)?.[name];
  if (typeof value !== "string" || value.trim() === "") throw new Error(`缺少參數 ${name}`);
  return value.trim();
}
