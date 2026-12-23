import { isDeepStrictEqual } from "node:util";
import type { Tool } from "../../shared/tools.ts";
import type { Call } from "./exercise.ts";

export function isStuck(calls: Call[], limit = 3): boolean {
  const recent = calls.slice(-limit);
  return recent.length === limit && recent.every((call) => isDeepStrictEqual(call, recent[0]));
}

export function once(tool: Tool): Tool {
  // ponytail: 只存在記憶體，重啟就消失；正式環境要把 idempotency key 存進資料庫
  let entries: { input: unknown; result: Promise<string> }[] = [];
  return {
    ...tool,
    run: (input) => {
      const existing = entries.find((e) => isDeepStrictEqual(e.input, input));
      if (existing) return existing.result;
      const entry = { input, result: Promise.try(() => tool.run(input)) }; // 先存 Promise，同時到的呼叫才會共用
      entries.push(entry);
      entry.result.catch(() => { entries = entries.filter((e) => e !== entry); });
      return entry.result;
    },
  };
}
