import { approxTokens } from "../../shared/tokens.ts";
import { moreLine, type Entry, type Injected, type Note, type TranscriptLog } from "./exercise.ts";

const blank = (text: string) => text.trim() === "";

export function createLog(): TranscriptLog {
  const entries: Entry[] = [];
  const find = (id: string) => entries.find((e) => e.id === id);
  return {
    append(entry) {
      for (const field of ["id", "session", "text"] as const) if (blank(entry[field])) throw new Error(`${field} 不可以是空白`);
      if (find(entry.id)) throw new Error(`${entry.id} 已經存在，紀錄不能改寫`);
      entries.push(structuredClone(entry));
    },
    get: (id) => structuredClone(find(id)),
    list: () => structuredClone(entries),
  };
}

export function assembleContext(log: TranscriptLog, notes: Note[], maxTokens: number): Injected {
  if (!Number.isInteger(maxTokens) || maxTokens <= 0) throw new Error("maxTokens 必須是正整數");
  const valid = (n: Note) => !blank(n.text) && n.sources.length > 0 && n.sources.every((s) => log.get(s));
  const ranked = notes.filter(valid).sort((a, b) => b.priority - a.priority); // filter 已經產生新的陣列
  const line = (n: Note) => `- ${n.text.trim().replace(/\s*[\r\n]+\s*/g, " ")}（${n.sources.join("、")}）`;
  const render = (chosen: Note[]) => {
    const rest = ranked.length - chosen.length;
    return [...chosen.map(line), ...(rest ? [moreLine(rest)] : [])].join("\n");
  };
  const fits = (chosen: Note[]) => approxTokens(render(chosen)) <= maxTokens;

  let chosen: Note[] = [];
  if (fits(ranked)) chosen = ranked; // 先試全部：此時不需要 moreLine
  else for (const n of ranked) if (fits([...chosen, n])) chosen.push(n);
  return {
    text: fits(chosen) ? render(chosen) : "",
    included: chosen.map((n) => n.id),
    omitted: ranked.filter((n) => !chosen.includes(n)).map((n) => n.id),
    rejected: notes.filter((n) => !valid(n)).map((n) => n.id),
  };
}
