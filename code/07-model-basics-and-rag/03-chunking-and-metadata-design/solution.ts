import type { Chunk, Doc, Options } from "./exercise.ts";

type Block = { kind: "code" | "table" | "text"; text: string; section: string[] };
const lengthOf = (text: string) => Array.from(text).length;

function check(doc: Doc, { chunkSize, overlap }: Options) {
  for (const key of ["id", "tenantId", "version", "text"] as const) if (!doc[key].trim()) throw new Error(`${key} 不可以是空白`);
  if (doc.roles.length === 0 || doc.roles.some((r) => !r.trim())) throw new Error("roles 至少要有一個，而且不可以是空白");
  const date = new Date(`${doc.effectiveFrom}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== doc.effectiveFrom) throw new Error("effectiveFrom 要是存在的日期，格式 YYYY-MM-DD");
  if (!Number.isInteger(chunkSize) || chunkSize < 1) throw new Error("chunkSize 要是 1 以上的整數");
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) throw new Error("overlap 要是 0 以上、小於 chunkSize 的整數");
}

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  const path: { level: number; title: string }[] = [];
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  let section: string[] = []; // 每個標題產生一個新的陣列，所以同名的兩節仍然分得開
  let previous: Block["kind"] | undefined; // 上一行所屬的區塊，空行和標題會中斷它
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const heading = /^(#{1,6}) (.*)$/.exec(line);
    if (heading) {
      while (path.length > 0 && path.at(-1)!.level >= heading[1]!.length) path.pop();
      path.push({ level: heading[1]!.length, title: heading[2]!.trim() });
      section = path.map((p) => p.title);
      previous = undefined;
    } else if (!line.trim()) {
      previous = undefined;
    } else {
      if (line.startsWith("```")) {
        const close = lines.findIndex((l, n) => n > i && l.startsWith("```"));
        const end = close === -1 ? lines.length - 1 : close;
        blocks.push({ kind: "code", text: lines.slice(i, end + 1).join("\n"), section });
        i = end;
        previous = "code";
        continue;
      }
      const kind = line.startsWith("|") ? "table" : "text";
      if (kind === previous) blocks.at(-1)!.text += `\n${line}`;
      else blocks.push({ kind, text: line, section });
      previous = kind;
    }
  }
  return blocks;
}

export function chunkDocument(doc: Doc, options: Options): Chunk[] {
  check(doc, options);
  const { chunkSize, overlap } = options;
  const blocks = parse(doc.text);
  if (blocks.length === 0) throw new Error("文件只有標題，沒有內容");

  const pieces: { text: string; section: string[]; oversized: boolean; closed: boolean }[] = [];
  for (const { kind, text, section } of blocks) {
    const last = pieces.at(-1);
    if (lengthOf(text) > chunkSize) {
      if (kind !== "text") {
        pieces.push({ text, section, oversized: true, closed: true });
        continue;
      }
      const letters = Array.from(text);
      for (let start = 0; ; start += chunkSize - overlap) {
        pieces.push({ text: letters.slice(start, start + chunkSize).join(""), section, oversized: false, closed: true });
        if (start + chunkSize >= letters.length) break;
      }
    } else if (last && !last.closed && last.section === section && lengthOf(`${last.text}\n\n${text}`) <= chunkSize) {
      last.text += `\n\n${text}`;
    } else {
      pieces.push({ text, section, oversized: false, closed: false });
    }
  }
  return pieces.map(({ text, section, oversized }, index) => ({
    id: `${doc.id}@${doc.version}#${index}`,
    docId: doc.id,
    tenantId: doc.tenantId,
    roles: [...doc.roles],
    version: doc.version,
    effectiveFrom: doc.effectiveFrom,
    section: [...section],
    index,
    text,
    oversized,
  }));
}
