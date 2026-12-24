import type { Answer, Cache, Flag, KeyParts, Outcome } from "./exercise.ts";

export function cacheKey({ tenantId, model, promptVersion, input }: KeyParts): string {
  const parts = [tenantId, model, promptVersion, input.trim().replace(/\s+/g, " ")];
  if (parts.some((part) => part.trim() === "")) throw new Error("快取 key 的欄位不可以是空的");
  return JSON.stringify(parts);
}

export function createCache({ ttlMs, maxEntries }: { ttlMs: number; maxEntries: number }): Cache {
  if (![ttlMs, maxEntries].every((n) => Number.isInteger(n) && n > 0)) throw new Error("ttlMs 與 maxEntries 必須是正整數");
  // Map 會記住放入的順序：最前面的就是最久沒有使用的
  const entries = new Map<string, { answer: Answer; storedAt: number }>();
  const expired = (storedAt: number, now: number) => now - storedAt >= ttlMs;

  return {
    get(key, now) {
      const entry = entries.get(key);
      if (!entry) return null;
      entries.delete(key);
      if (expired(entry.storedAt, now)) return null;
      entries.set(key, entry); // 移到最後面，代表剛用過
      return structuredClone(entry.answer);
    },
    set(key, answer, now) {
      entries.delete(key);
      if (entries.size >= maxEntries) for (const [k, e] of entries) if (expired(e.storedAt, now)) entries.delete(k);
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value!);
      entries.set(key, { answer: structuredClone(answer), storedAt: now });
    },
  };
}

export function uxFlags({ status, sources, action, fromCache }: Outcome): Flag[] {
  if (status !== "ok") return ["show_fallback", "offer_human"];
  if (fromCache && action) throw new Error("操作不可以從快取重播");
  const flags: Flag[] = ["ai_disclaimer", sources.length > 0 ? "show_sources" : "no_source_warning"];
  if (fromCache) flags.push("show_cached_time");
  if (action && action.risk !== "low") flags.push("require_confirmation");
  return flags;
}
