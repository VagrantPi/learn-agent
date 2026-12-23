import type { Llm, Reply } from "../../shared/llm.ts";

export type CallLog = { ms: number; stopReason: string; usage?: Reply["usage"] };

/** 包住 llm，記下每次呼叫。成功或失敗都要記，失敗的往往更重要。 */
export function observed(llm: Llm, log: (entry: CallLog) => void): Llm {
  return async (request) => {
    const start = performance.now();
    const ms = () => Math.round(performance.now() - start);
    try {
      const reply = await llm(request);
      log({ ms: ms(), stopReason: String(reply.stop_reason), usage: reply.usage });
      return reply;
    } catch (error) {
      log({ ms: ms(), stopReason: `error: ${error instanceof Error ? error.name : "unknown"}` });
      throw error; // 只記錄，不吞掉
    }
  };
}
