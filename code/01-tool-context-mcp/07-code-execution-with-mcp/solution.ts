import { approxTokens } from "../../shared/tokens.ts";
import type { Script, Vault } from "./exercise.ts";
import { serversApi, toolFile, type McpTool } from "./main.ts";

export function searchTools(catalog: McpTool[], query: string, detail: "name" | "summary" | "full"): string {
  const q = query.toLowerCase();
  const found = catalog.filter((t) => `${t.server}.${t.name} ${t.description}`.toLowerCase().includes(q));
  if (found.length === 0) return `找不到和「${query}」有關的工具。可以改用 server 名稱搜尋：${[...new Set(catalog.map((t) => t.server))].join("、")}`;
  return found.map((t) => {
    if (detail === "full") return toolFile(t);
    return detail === "name" ? `${t.server}.${t.name}` : `${t.server}.${t.name}：${t.description}`;
  }).join("\n");
}

const PATTERNS = [
  ["EMAIL", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ["PHONE", /(?<!\d)09\d{2}-?\d{3}-?\d{3}(?!\d)/g],
] as const;

export function createVault(): Vault {
  const tokens = new Map<string, string>(); // 真正的值 → 代號
  const values = new Map<string, string>(); // 代號 → 真正的值
  const counts = { EMAIL: 0, PHONE: 0 };
  return {
    mask: (text) => PATTERNS.reduce((result, [kind, pattern]) => result.replace(pattern, (value) => {
      const known = tokens.get(value);
      if (known) return known;
      const token = `[${kind}_${++counts[kind]}]`;
      tokens.set(value, token);
      values.set(token, value);
      return token;
    }), text),
    unmask: (text) => text.replace(/\[(?:EMAIL|PHONE)_\d+\]/g, (token) => values.get(token) ?? token),
  };
}

export async function runScript(script: Script, catalog: McpTool[], vault: Vault, maxTokens: number): Promise<string> {
  // 參數在離開執行環境、送往 MCP server 之前，才換回真正的值
  const servers = serversApi(catalog.map((t) => ({
    ...t,
    run: (input) => t.run(Object.fromEntries(Object.entries(input).map(([key, value]) => [key, vault.unmask(value)]))),
  })));
  const lines: string[] = [];
  const tail: string[] = [];
  try {
    await script(servers, (value) => lines.push(...vault.mask(typeof value === "string" ? value : JSON.stringify(value)).split("\n")));
  } catch (error) {
    tail.push(`錯誤：${vault.mask(error instanceof Error ? error.message : String(error))}`);
  }

  const render = (count: number) => {
    const omitted = lines.length - count;
    return [...lines.slice(0, count), ...tail, ...(omitted ? [`（省略了 ${omitted} 行。請先在程式裡篩選或彙總，再輸出）`] : [])].join("\n");
  };
  let count = lines.length;
  while (count > 0 && approxTokens(render(count)) > maxTokens) count--;
  return render(count);
}
