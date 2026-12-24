import { INVISIBLE, SENSITIVE, type Boundary, type Secret } from "./exercise.ts";

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const clean = (text: string) => text.replace(INVISIBLE, "").replace(/[&<>"]/g, (c) => ENTITIES[c]!);

// 每個字元之間，都允許空白或看不見的字元
const GAP = `(?:\\s|${INVISIBLE.source})*`;
const loosely = (value: string) => [...value.replace(INVISIBLE, "").replace(/\s/g, "")].map((c) => c.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")).join(GAP);

export function createBoundary(secrets: Secret[]): Boundary {
  const names = secrets.map((s) => s.name);
  if (names.some((n) => n.trim() === "") || new Set(names).size !== names.length) throw new Error("secret 的 name 不可以空白或重複");
  const short = secrets.find((s) => s.value.replace(INVISIBLE, "").replace(/\s/g, "").length < 8);
  if (short) throw new Error(`secret「${short.name}」太短，至少要 8 個字`);

  // 較長的排前面，重疊時就會先比對到它。一次比對全部，已經換掉的文字不會再被比對
  const ordered = secrets.map((s) => ({ ...s })).sort((a, b) => b.value.length - a.value.length);
  const pattern = ordered.length > 0 ? new RegExp(ordered.map((s) => `(${loosely(s.value)})`).join("|"), "giu") : null;

  const screen = (text: string) => {
    const found = new Set<string>();
    const masked = pattern === null ? text : text.replace(pattern, (...args) => {
      const { name } = ordered[args.slice(1, ordered.length + 1).findIndex((group) => group !== undefined)]!;
      found.add(name);
      return `[已遮罩：${name}]`;
    });
    return { text: masked, leaked: names.filter((n) => found.has(n)) };
  };

  return {
    screen,
    wrap(source, text) {
      const label = clean(source);
      if (label.trim() === "") throw new Error("缺少來源");
      return `<untrusted_data source="${label}">\n${clean(text)}\n</untrusted_data>`;
    },
    buildSystem(instructions, settings = {}) {
      const lines = Object.entries(settings).map(([key, value]) => {
        const plain = key.toLowerCase().replace(/[^a-z]/g, "");
        if (plain.endsWith("token") || SENSITIVE.some((word) => plain.includes(word))) throw new Error("設定的名稱看起來是機密，不可以放進 system prompt");
        return `${key}: ${value}`;
      });
      const system = lines.length > 0 ? `${instructions}\n\n${lines.join("\n")}` : instructions;
      const { leaked } = screen(system);
      if (leaked.length > 0) throw new Error(`system prompt 含有機密：${leaked.join("、")}`);
      return system;
    },
  };
}
