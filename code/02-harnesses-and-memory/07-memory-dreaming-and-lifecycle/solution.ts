import type { Batch, Memory, Options, Proposal, Store } from "./exercise.ts";

const unique = (items: string[]) => [...new Set(items)];

export function applyBatch(store: Store, batch: Batch, { sessionOf, now, minSessions }: Options): Store {
  const next = structuredClone(store); // 只改複本。中途拋出錯誤時，呼叫端手上的 store 完全沒變
  const expired = (at: string | null) => at !== null && !(Date.parse(at) > Date.parse(now)); // 無效的時間會變成 NaN，也當作過期
  const deleted = (source: string) => next.deletedSources.includes(source);

  next.memories = next.memories.filter((m) => !expired(m.expiresAt) && !m.sources.some(deleted));
  if (next.appliedBatches.includes(batch.id)) return next;

  const create = (memory: Omit<Memory, "id">) => next.memories.push({ id: `m${next.nextId++}`, ...memory });
  const find = (id: string) => {
    const memory = next.memories.find((m) => m.id === id);
    if (!memory) throw new Error(`沒有 ${id}`);
    return memory;
  };

  function apply(p: Proposal): void {
    if (p.op === "remove") {
      const target = find(p.id);
      next.memories = next.memories.filter((m) => m !== target);
      return;
    }
    const text = p.text.trim();
    if (!text) throw new Error("text 不可以是空白");
    const same = next.memories.find((m) => m.text.trim() === text);

    if (p.op === "add") {
      for (const s of p.sources) if (!sessionOf.has(s) || deleted(s)) throw new Error(`來源 ${s} 不存在或已刪除`);
      const sessions = new Set(p.sources.map((s) => sessionOf.get(s)));
      if (sessions.size < minSessions || sessions.size === 0) throw new Error(`只有 ${sessions.size} 個 session 的依據`);
      if (expired(p.expiresAt)) throw new Error("expiresAt 無效或已經過期");
      if (same) same.sources = unique([...same.sources, ...p.sources]);
      else create({ text, sources: unique(p.sources), expiresAt: p.expiresAt });
      return;
    }

    if (p.ids.length < 2 || unique(p.ids).length !== p.ids.length) throw new Error("要合併至少兩條不同的記憶");
    const parts = p.ids.map(find);
    if (same && !parts.includes(same)) throw new Error(`和 ${same.id} 的內容相同`);
    const dates = parts.flatMap((m) => m.expiresAt ?? []).sort((a, b) => Date.parse(a) - Date.parse(b));
    next.memories = next.memories.filter((m) => !parts.includes(m));
    create({ text, sources: unique(parts.flatMap((m) => m.sources)), expiresAt: dates[0] ?? null });
  }

  batch.proposals.forEach((p, i) => {
    try {
      apply(p);
    } catch (error) {
      throw new Error(`第 ${i + 1} 項：${(error as Error).message}`);
    }
  });
  next.appliedBatches.push(batch.id);
  return next;
}
