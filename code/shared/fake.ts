import type { Llm, Reply, Request } from "./llm.ts";

type Scripted = string | { tool: string; input: unknown };

/** 照劇本回覆的假模型，並記下每次收到的請求。不需要 API key，也不花錢。 */
export function fakeLlm(...script: Scripted[]): Llm & { requests: Request[] } {
  const requests: Request[] = [];
  const llm: Llm = async (request) => {
    requests.push(structuredClone(request));
    const next = script[requests.length - 1];
    if (next === undefined) throw new Error(`劇本只有 ${script.length} 句，卻呼叫了第 ${requests.length} 次`);
    const reply =
      typeof next === "string"
        ? { stop_reason: "end_turn", content: [{ type: "text", text: next, citations: null }] }
        : { stop_reason: "tool_use", content: [{ type: "tool_use", id: `call_${requests.length}`, name: next.tool, input: next.input }] };
    return reply as Reply;
  };
  return Object.assign(llm, { requests });
}
