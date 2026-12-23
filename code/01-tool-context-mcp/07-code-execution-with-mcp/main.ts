import { createContext, runInContext } from "node:vm";
import type Anthropic from "@anthropic-ai/sdk";
import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Request } from "../../shared/llm.ts";
import { approxTokens, schemaTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";

/** MCP server 提供的一個工具。這裡用本機函式代替真的連線。 */
export type McpTool = {
  server: string;
  name: string;
  description: string;
  params: Record<string, string>; // 參數名稱 → 說明，全部都是必填字串
  run: (input: Record<string, string>) => unknown;
};

// ---- 做法一：每個 MCP 工具都直接交給模型 ----

export const directTools = (catalog: McpTool[]): AgentTool[] =>
  catalog.map((t) => ({
    spec: {
      name: `${t.server}__${t.name}`,
      description: t.description,
      input_schema: {
        type: "object",
        properties: Object.fromEntries(Object.entries(t.params).map(([name, description]) => [name, { type: "string", description }])),
        required: Object.keys(t.params),
      },
    },
    run: (input) => JSON.stringify(t.run(input as Record<string, string>)),
  }));

// ---- 做法二：把工具變成程式 API，模型寫程式來呼叫 ----

export const toolPath = (t: McpTool): string => `servers/${t.server}/${t.name}.ts`;

/** 每個工具對應一個檔案。模型讀了檔案，才知道怎麼呼叫。 */
export function toolFile(t: McpTool): string {
  const params = Object.entries(t.params).map(([name, text]) => `  ${name}: string; // ${text}`);
  return [`/** ${t.description} */`, `servers.${t.server}.${t.name}(input: {`, ...params, "}): Promise<any>"].join("\n");
}

/** 給程式用的物件：servers.sheets.getRows({ … }) */
export function serversApi(catalog: McpTool[]) {
  const api: Record<string, Record<string, (input: Record<string, string>) => Promise<unknown>>> = {};
  for (const t of catalog) (api[t.server] ??= {})[t.name] = async (input) => t.run(input);
  return api;
}

/**
 * 執行模型寫的程式，只回傳 console.log 的內容。
 * 注意：node:vm 不是安全邊界，這裡只執行課程附的劇本。正式環境要用真的 sandbox，並限制時間、記憶體與網路。
 */
export async function runCode(code: string, globals: Record<string, unknown>): Promise<string> {
  const lines: string[] = [];
  const log = (...args: unknown[]) => void lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  await runInContext(`(async () => {\n${code}\n})()`, createContext({ ...globals, console: { log } }), { timeout: 1000 });
  return lines.join("\n") || "（程式沒有輸出。需要看結果請用 console.log）";
}

export function codeTools(catalog: McpTool[], globals: Record<string, unknown> = {}): AgentTool[] {
  const text = (name: string, description: string) => ({ type: "object" as const, properties: { [name]: { type: "string", description } }, required: [name] });
  return [
    {
      spec: { name: "list_files", description: "列出某個目錄下的工具檔案。", input_schema: text("path", "例如 servers/crm/") },
      run: (input) => catalog.map(toolPath).filter((p) => p.startsWith(stringField(input, "path"))).join("\n") || "沒有檔案",
    },
    {
      spec: { name: "read_file", description: "讀取一個工具檔案，了解怎麼呼叫它。", input_schema: text("path", "例如 servers/crm/addTag.ts") },
      run: (input) => {
        const path = stringField(input, "path");
        const found = catalog.find((t) => toolPath(t) === path);
        if (!found) throw new Error(`沒有 ${path}，請先用 list_files 查看`);
        return toolFile(found);
      },
    },
    {
      spec: { name: "run_code", description: "執行 JavaScript。可以用 await 呼叫 servers 底下的工具。只有 console.log 的內容會回傳，所以先篩選再輸出。", input_schema: text("code", "要執行的程式") },
      run: (input) => runCode(stringField(input, "code"), { servers: serversApi(catalog), ...globals }),
    },
  ];
}

// ---- 示範資料：五個 server，共 20 個工具 ----

export type Row = { customer_id: string; name: string; email: string; status: string; amount: number; note: string };
export const sampleRows = (count = 200): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    customer_id: `C${1000 + i}`,
    name: `客戶${i}`,
    email: `user${i}@example.com`,
    status: i % 40 === 7 ? "待付款" : "已付款",
    amount: 500 + i * 10,
    note: "由業務系統每日匯入",
  }));

export function sampleCatalog(rows: Row[], tags: string[]): McpTool[] {
  const idle = (server: string, name: string, description: string, ...params: string[]): McpTool => ({
    server, name, description, params: Object.fromEntries(params.map((p) => [p, `${p} 的值，格式請參考系統文件`])), run: () => ({ ok: true }),
  });
  return [
    { server: "sheets", name: "getRows", description: "讀取試算表的所有資料列。欄位有 customer_id、name、email、status、amount。", params: { sheet_id: "試算表代號，例如 orders-2026-12" }, run: () => rows },
    idle("sheets", "appendRow", "在試算表最後加上一列資料。", "sheet_id", "values"),
    idle("sheets", "createSheet", "建立新的試算表，並設定標題與欄位。", "title", "columns"),
    idle("sheets", "shareSheet", "把試算表分享給指定的同事，並設定檢視或編輯權限。", "sheet_id", "email", "role"),
    { server: "crm", name: "addTag", description: "替一位客戶加上標籤。重複加同一個標籤不會有影響。", params: { customer_id: "客戶編號，例如 C1007", tag: "標籤文字" }, run: ({ customer_id, tag }) => { tags.push(`${customer_id}:${tag}`); return { ok: true, customer_id, tag }; } },
    idle("crm", "getCustomer", "用客戶編號讀取完整的客戶資料，包含聯絡方式與歷史紀錄。", "customer_id"),
    idle("crm", "updateCustomer", "更新客戶資料的指定欄位，未提供的欄位不變。", "customer_id", "field", "value"),
    idle("crm", "createLead", "建立新的潛在客戶，並指派負責的業務。", "name", "email", "owner"),
    ...["postMessage", "getHistory", "createChannel", "inviteUser"].map((n) => idle("chat", n, `聊天系統的 ${n} 操作。使用前請確認頻道是否公開。`, "channel", "text")),
    ...["createEvent", "listEvents", "updateEvent", "deleteEvent"].map((n) => idle("calendar", n, `行事曆的 ${n} 操作。時間一律使用 ISO 8601 格式。`, "calendar_id", "start", "end")),
    ...["createIssue", "listIssues", "closeIssue", "addComment"].map((n) => idle("tracker", n, `工單系統的 ${n} 操作。需要專案代號與工單內容。`, "project", "issue_id", "body")),
  ];
}

const approve = async () => true;
const TASK = "把試算表 orders-2026-12 裡所有「待付款」的客戶，在 CRM 加上標籤「需追蹤」。";
export const SCRIPT = `const rows = await servers.sheets.getRows({ sheet_id: "orders-2026-12" });
const pending = rows.filter((r) => r.status === "待付款");
for (const r of pending) await servers.crm.addTag({ customer_id: r.customer_id, tag: "需追蹤" });
console.log("已標記 " + pending.length + " 位：" + pending.map((r) => r.customer_id).join("、"));`;
const DONE = "已替所有待付款的客戶加上「需追蹤」。";

export async function runDirect(rows = sampleRows()) {
  const tags: string[] = [];
  const pending = rows.filter((r) => r.status === "待付款");
  const llm = fakeLlm(
    { tool: "sheets__getRows", input: { sheet_id: "orders-2026-12" } },
    ...pending.map((r) => ({ tool: "crm__addTag", input: { customer_id: r.customer_id, tag: "需追蹤" } })),
    DONE,
  );
  await runAgent(llm, { system: "你是業務助理。", tools: directTools(sampleCatalog(rows, tags)), approve }, TASK);
  return { requests: llm.requests, tags };
}

export async function runWithCode(rows = sampleRows()) {
  const tags: string[] = [];
  const catalog = sampleCatalog(rows, tags);
  const servers = [...new Set(catalog.map((t) => t.server))].join("、");
  const llm = fakeLlm(
    { tool: "list_files", input: { path: "servers/" } },
    { tool: "read_file", input: { path: "servers/sheets/getRows.ts" } },
    { tool: "read_file", input: { path: "servers/crm/addTag.ts" } },
    { tool: "run_code", input: { code: SCRIPT } },
    DONE,
  );
  await runAgent(llm, { system: `你是業務助理。可用的 server：${servers}。工具檔案在 servers/ 底下。`, tools: codeTools(catalog), approve }, TASK);
  return { requests: llm.requests, tags };
}

export const requestTokens = (r: Request): number => approxTokens(JSON.stringify(r));

if (import.meta.main) {
  const catalog = sampleCatalog(sampleRows(), []);
  console.log(`工具定義：直接交給模型 ${schemaTokens(directTools(catalog).map((t) => t.spec) as Anthropic.Tool[])}，程式做法 ${schemaTokens(codeTools(catalog).map((t) => t.spec) as Anthropic.Tool[])}`);
  for (const [name, run] of Object.entries({ "直接呼叫": await runDirect(), "寫程式呼叫": await runWithCode() })) {
    const sizes = run.requests.map(requestTokens);
    console.log(`${name}：${sizes.length} 次請求 [${sizes.join(", ")}]，合計 ${sizes.reduce((a, b) => a + b, 0)}，標記 ${run.tags.length} 位`);
  }
}
