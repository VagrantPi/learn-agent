import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Request } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";
import { Workspace } from "../../shared/workspace.ts";
import { codeTools, runCode, sampleCatalog, sampleRows, serversApi, type McpTool } from "../07-code-execution-with-mcp/main.ts";

// ---- 狀態：中間結果存成檔案，下一段程式接著用 ----

/** 給程式用的檔案 API。內容留在執行環境，不會自動進入模型的 context。 */
export const filesApi = (ws: Workspace) => ({
  read: async (path: string) => ws.read(path),
  write: async (path: string, text: string) => ws.write(path, text),
  exists: async (path: string) => ws.exists(path),
});

// ---- Skill：把可以用的程式存起來，附上說明 ----

export type Skill = { name: string; description: string; usage: string; code: string };
const dir = (name: string) => `skills/${name}`;

export function saveSkill(ws: Workspace, { name, description, usage, code }: Skill): void {
  ws.write(`${dir(name)}/SKILL.md`, `---\nname: ${name}\ndescription: ${description}\n---\n${usage}`);
  ws.write(`${dir(name)}/script.js`, code);
}

/** 啟動時放進 system 的只有名稱與說明，完整內容等用到才讀。 */
export function skillIndex(ws: Workspace): string {
  return ws.list("skills/").filter((p) => p.endsWith("/SKILL.md")).map((p) => {
    const text = ws.read(p);
    const field = (name: string) => text.match(new RegExp(`^${name}: (.*)$`, "m"))?.[1] ?? "";
    return `- ${field("name")}：${field("description")}`;
  }).join("\n") || "（還沒有 skill）";
}

/** 讓程式可以呼叫 skills.tag_pending_customers({ … })。每個 script.js 是一個 async 函式的內容，參數叫 input。 */
export function skillsApi(ws: Workspace, globals: Record<string, unknown>) {
  const names = ws.list("skills/").filter((p) => p.endsWith("/script.js")).map((p) => p.split("/")[1]!);
  return Object.fromEntries(names.map((name) => [name, (input: unknown) => runCode(ws.read(`${dir(name)}/script.js`), { ...globals, input })]));
}

export function skillTools(ws: Workspace, catalog: McpTool[]): AgentTool[] {
  const text = (description: string) => ({ type: "string", description });
  const globals = { servers: serversApi(catalog), files: filesApi(ws) };
  return [
    ...codeTools(catalog, { ...globals, skills: skillsApi(ws, globals) }),
    {
      spec: { name: "skill_read", description: "讀取一個 skill 的 SKILL.md，了解怎麼使用。", input_schema: { type: "object", properties: { name: text("system 裡列出的 skill 名稱") }, required: ["name"] } },
      run: (input) => ws.read(`${dir(stringField(input, "name"))}/SKILL.md`),
    },
    {
      spec: {
        name: "skill_save",
        description: "把剛才執行成功、以後還會用到的程式存成 skill。會變動的值改成從 input 讀取。",
        input_schema: { type: "object", properties: { name: text("英文小寫與底線"), description: text("做什麼、什麼時候用"), usage: text("呼叫範例"), code: text("程式內容") }, required: ["name", "description", "usage", "code"] },
      },
      run: (input) => {
        const skill = { name: stringField(input, "name"), description: stringField(input, "description"), usage: stringField(input, "usage"), code: stringField(input, "code") };
        saveSkill(ws, skill);
        return `已存成 ${skill.name}`;
      },
    },
  ];
}

// ---- 示範：這個月寫好的程式，下個月直接用 ----

export const TAG_SKILL: Skill = {
  name: "tag_pending_customers",
  description: "把試算表中待付款的客戶，在 CRM 加上標籤。每月催款時使用。",
  usage: 'console.log(await skills.tag_pending_customers({ sheet_id: "orders-2026-12", tag: "需追蹤" }))',
  code: `const rows = await servers.sheets.getRows({ sheet_id: input.sheet_id });
const pending = rows.filter((r) => r.status === "待付款");
for (const r of pending) await servers.crm.addTag({ customer_id: r.customer_id, tag: input.tag });
console.log("已標記 " + pending.length + " 位");`,
};
const system = (ws: Workspace) => `你是業務助理。工具檔案在 servers/ 底下。\n\n<skills>\n${skillIndex(ws)}\n</skills>`;
const approve = async () => true;

export async function twoSessions() {
  const ws = new Workspace(); // 兩個 session 之間，只有它會留下來
  const tags: string[] = [];
  const catalog = sampleCatalog(sampleRows(), tags);

  const first = fakeLlm(
    { tool: "read_file", input: { path: "servers/sheets/getRows.ts" } },
    { tool: "read_file", input: { path: "servers/crm/addTag.ts" } },
    { tool: "run_code", input: { code: TAG_SKILL.code.replace("input.sheet_id", '"orders-2026-12"').replace("input.tag", '"需追蹤"') } },
    { tool: "skill_save", input: TAG_SKILL },
    "已完成，並存成 skill。",
  );
  await runAgent(first, { system: system(ws), tools: skillTools(ws, catalog), approve }, "標記 12 月待付款的客戶。");

  const second = fakeLlm(
    { tool: "skill_read", input: { name: TAG_SKILL.name } },
    { tool: "run_code", input: { code: 'console.log(await skills.tag_pending_customers({ sheet_id: "orders-2027-01", tag: "需追蹤" }))' } },
    "已完成。",
  );
  await runAgent(second, { system: system(ws), tools: skillTools(ws, catalog), approve }, "標記 1 月待付款的客戶。");
  return { first: first.requests, second: second.requests, ws, tags };
}

export const requestTokens = (r: Request): number => approxTokens(JSON.stringify(r));

if (import.meta.main) {
  const { first, second, ws } = await twoSessions();
  for (const [name, requests] of Object.entries({ "第一次，自己寫程式": first, "第二次，使用 skill": second })) {
    const sizes = requests.map(requestTokens);
    console.log(`${name}：${sizes.length} 次請求 [${sizes.join(", ")}]，合計 ${sizes.reduce((a, b) => a + b, 0)}`);
  }
  console.log(`\n留下的檔案：${ws.list().join("、")}\n索引：約 ${approxTokens(skillIndex(ws))} tokens\n${skillIndex(ws)}\n\n${ws.read("skills/tag_pending_customers/SKILL.md")}`);
}
