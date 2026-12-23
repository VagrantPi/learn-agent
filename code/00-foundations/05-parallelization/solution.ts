import type { Llm } from "../../shared/llm.ts";
import type { Review } from "./exercise.ts";
import { flag } from "./main.ts";

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++; // 取號和遞增之間沒有 await，所以不會重複取到同一個
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function reviewDraft(llm: Llm, draft: string, rules: string[]): Promise<Review[]> {
  return mapLimit(rules, 3, async (rule): Promise<Review> => {
    try {
      return { rule, status: (await flag(llm, rule, draft)) ? "fail" : "pass" };
    } catch {
      return { rule, status: "error" };
    }
  });
}
