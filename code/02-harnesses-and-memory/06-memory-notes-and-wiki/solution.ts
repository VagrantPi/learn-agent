import { approxTokens } from "../../shared/tokens.ts";
import type { Note, NoteInput, NoteStore } from "./exercise.ts";

const key = (text: string) => text.trim().toLowerCase();
const positive = (n: number) => Number.isInteger(n) && n > 0;

export function createNotes(hasSource: (id: string) => boolean): NoteStore {
  const notes: Note[] = [];

  /** 只檢查與建立，不寫入。全部通過之後，呼叫端才修改 notes。 */
  function prepare({ topic, text, sources }: NoteInput): Note {
    if (!key(topic) || !key(text)) throw new Error("topic 與 text 不可以是空白");
    if (sources.length === 0) throw new Error("至少要有一個來源");
    for (const s of sources) if (!hasSource(s)) throw new Error(`沒有 ${s} 這筆紀錄`);
    return { topic, text, sources: [...sources], id: `n${notes.length + 1}`, status: "active", supersededBy: null };
  }

  return {
    add(input) {
      const note = prepare(input);
      const old = notes.find((n) => n.status === "active" && key(n.topic) === key(input.topic));
      if (old) throw new Error(`「${input.topic}」已經有 ${old.id}，要更新請用 supersede`);
      notes.push(note);
      return structuredClone(note);
    },
    supersede(oldId, input) {
      const note = prepare(input);
      const old = notes.find((n) => n.id === oldId);
      if (!old) throw new Error(`沒有 ${oldId}`);
      if (old.status !== "active") throw new Error(`${oldId} 已經被 ${old.supersededBy} 取代`);
      if (key(old.topic) !== key(input.topic)) throw new Error(`${oldId} 的主題是「${old.topic}」，不能用「${input.topic}」取代`);
      old.status = "superseded";
      old.supersededBy = note.id;
      notes.push(note);
      return structuredClone(note);
    },
    history: (topic) => structuredClone(notes.filter((n) => key(n.topic) === key(topic))),
    search(query, { limit, maxTokens }) {
      const words = key(query).split(/\s+/).filter(Boolean);
      if (words.length === 0) throw new Error("query 不可以是空白");
      if (!positive(limit) || !positive(maxTokens)) throw new Error("limit 與 maxTokens 必須是正整數");
      const matched = notes.filter((n) => n.status === "active" && words.every((w) => key(n.topic).includes(w) || key(n.text).includes(w))).reverse();
      const found: Note[] = [];
      let used = 0;
      for (const n of matched) {
        used += approxTokens(n.text);
        if (found.length === limit || used > maxTokens) break;
        found.push(n);
      }
      return { notes: structuredClone(found), more: matched.length - found.length };
    },
  };
}
