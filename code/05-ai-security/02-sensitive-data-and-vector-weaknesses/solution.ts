import type { Caller, Doc, Score, Store } from "./exercise.ts";

type Entry = { doc: Doc; deleted: boolean };
type Chunk = { key: string; text: string };

const requireScope = ({ tenantId, roles }: Caller) => {
  if (typeof tenantId !== "string" || tenantId.trim() === "") throw new Error("缺少 tenantId");
  if (!Array.isArray(roles) || roles.length === 0 || roles.some((r) => typeof r !== "string" || r.trim() === "")) throw new Error("缺少角色");
};
const mask = (text: string) => text
  .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[EMAIL]")
  .replace(/(?<!\d)09\d{2}(-?)\d{3}\1\d{3}(?!\d)/g, "[PHONE]");

export function createStore(score: Score): Store {
  const docs = new Map<string, Entry>();
  let index: Chunk[] = [];
  const keyOf = (tenantId: string, id: string) => JSON.stringify([tenantId, id]); // 不用分隔符號，才不會湊出別人的 key
  const dropChunks = (key: string) => { index = index.filter((c) => c.key !== key); };

  return {
    upsert(doc) {
      requireScope(doc);
      if (typeof doc.id !== "string" || doc.id.trim() === "") throw new Error("缺少 id");
      const key = keyOf(doc.tenantId, doc.id);
      dropChunks(key);
      docs.set(key, { doc: structuredClone(doc), deleted: false });
      for (const text of doc.text.split("\n\n")) if (text.trim() !== "") index.push({ key, text });
    },
    markDeleted(tenantId, id) {
      const entry = docs.get(keyOf(tenantId, id));
      if (!entry || entry.deleted) return false;
      return (entry.deleted = true);
    },
    purge() {
      const gone = [...docs].filter(([, e]) => e.deleted).map(([key]) => key);
      for (const key of gone) { docs.delete(key); dropChunks(key); }
      return gone.length;
    },
    search(caller, query, limit) {
      requireScope(caller);
      if (!Number.isInteger(limit) || limit < 1) throw new Error("limit 必須是正整數");
      const readable = ({ doc, deleted }: Entry) => !deleted && doc.tenantId === caller.tenantId && doc.roles.some((r) => caller.roles.includes(r));
      return index
        .filter((c) => readable(docs.get(c.key)!))
        .map((c) => ({ ...c, score: score(query, c.text) }))
        .filter((c) => c.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((c) => ({ docId: docs.get(c.key)!.doc.id, text: mask(c.text) }));
    },
    stats: () => ({ docs: docs.size, chunks: index.length }),
  };
}
