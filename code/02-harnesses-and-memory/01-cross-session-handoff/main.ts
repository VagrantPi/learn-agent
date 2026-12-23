import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm } from "../../shared/llm.ts";
import { stringField } from "../../shared/tools.ts";
import { Workspace } from "../../shared/workspace.ts";

// ---- 交接用的檔案，檔名沿用原文 ----

export const FEATURES = "feature_list.json";
export const PROGRESS = "claude-progress.txt";
export const INIT = "init.sh";
export type Feature = { id: string; description: string; passes: boolean };

export const readFeatures = (ws: Workspace): Feature[] => JSON.parse(ws.read(FEATURES)) as Feature[];
export const writeFeatures = (ws: Workspace, features: Feature[]): void => ws.write(FEATURES, JSON.stringify(features, null, 2));

/** Initializer 的產物：功能清單、啟動腳本、進度檔，以及第一個 checkpoint。 */
export function initialize(ws: Workspace, features: Omit<Feature, "passes">[]): void {
  writeFeatures(ws, features.map((f) => ({ ...f, passes: false })));
  ws.write(INIT, "npm install && npm run dev");
  ws.write(PROGRESS, "初始化完成，還沒有實作任何功能。\n");
  ws.commit("初始化：功能清單、init.sh、進度檔");
}

// ---- 示範專案：訂單匯出服務，每個功能一個檔案 ----

export const PLAN = [
  { id: "create", description: "可以建立匯出工作，並取得工作編號" },
  { id: "status", description: "可以用工作編號查詢進度" },
  { id: "download", description: "完成後可以下載檔案" },
];
export const sourcePath = (id: string) => `src/${id}.ts`;
export const finished = (id: string) => `export function ${id}() { /* 完整實作 */ }`;
export const halfDone = (id: string) => `export function ${id}() { // TODO 寫到一半`;

export const works = (ws: Workspace, id: string): boolean => ws.exists(sourcePath(id)) && ws.read(sourcePath(id)) === finished(id);
/** 模擬執行 init.sh：有任何寫到一半的檔案，服務就啟動不了。 */
export function startServer(ws: Workspace): string {
  const broken = ws.list("src/").filter((p) => ws.read(p).includes("TODO"));
  if (broken.length) throw new Error(`服務無法啟動：${broken.join("、")} 語法錯誤`);
  return "服務已啟動，基本流程正常";
}

export function workspaceTools(ws: Workspace): AgentTool[] {
  const tool = (name: string, description: string, params: string[], run: (get: (name: string) => string) => string): AgentTool => ({
    spec: { name, description, input_schema: { type: "object", properties: Object.fromEntries(params.map((p) => [p, { type: "string" }])), required: params } },
    run: (input) => run((name) => stringField(input, name)),
  });
  return [
    tool("list_files", "列出工作目錄的所有檔案。", [], () => ws.list().join("\n") || "（空的）"),
    tool("read_file", "讀取一個檔案。", ["path"], (get) => ws.read(get("path"))),
    tool("write_file", "寫入一個檔案，會覆蓋原本的內容。", ["path", "text"], (get) => { ws.write(get("path"), get("text")); return "已寫入"; }),
    tool("git_log", "列出最近 20 個 checkpoint。", [], () => ws.log().join("\n") || "（沒有紀錄）"),
    tool("run_init", "執行 init.sh，啟動服務並測試基本流程。", [], () => startServer(ws)),
    tool("git_commit", "建立 checkpoint。", ["message"], (get) => `已建立 #${ws.commit(get("message")).id}`),
  ];
}

// ---- 兩種 prompt。system 與工具都一樣，只有第一則訊息不同 ----

export const WORKER_PROMPT = `你要接手一個進行中的專案，而且不記得之前的任何事。依序執行：
1. 讀 ${PROGRESS} 與 git log，了解最近做了什麼
2. 讀 ${FEATURES}，選出最優先、passes 還是 false 的一項，這次只做這一項
3. 執行 ${INIT}，確認服務正常。壞掉就先修好，不要開始新功能
4. 實作並完整測試，通過才把 passes 改成 true
5. 收尾：更新 ${PROGRESS}，寫下做了什麼、下一步是什麼，然後 commit`;
const GOAL = "做一個訂單匯出服務，可以建立工作、查詢進度、下載檔案。";

/** 每次都是新的歷史。工作區是兩個 session 之間唯一的連結。 */
export async function session(llm: Llm, ws: Workspace, prompt: string, maxSteps = 20) {
  const result = await runAgent(llm, { system: "你是 coding agent。", tools: workspaceTools(ws), approve: async () => true, maxSteps }, prompt);
  return result.status === "done" ? result.text : "（context 用完，工作中斷）";
}

const read = (path: string) => ({ tool: "read_file", input: { path } });
const write = (path: string, text: string) => ({ tool: "write_file", input: { path, text } });
const call = (tool: string) => ({ tool, input: {} });

/** 對照組：只給目標，沒有任何交接。 */
export async function blindRelay() {
  const ws = new Workspace();
  const said = [
    // 一次想做完，context 用完時留下寫到一半的檔案
    await session(fakeLlm(write(sourcePath("create"), finished("create")), write(sourcePath("status"), halfDone("status"))), ws, GOAL, 2),
    // 不知道 create 已經完成，整個重寫，又中斷
    await session(fakeLlm(call("list_files"), read(sourcePath("status")), write(sourcePath("create"), halfDone("create"))), ws, GOAL, 3),
    // 看到檔案都在，就宣布完成
    await session(fakeLlm(call("list_files"), "檔案都已經建立，服務完成了。"), ws, GOAL),
  ];
  return { ws, said };
}

/** 實驗組：第一個 session 只負責初始化，之後每個 session 都照同一套流程。 */
export async function handoffRelay() {
  const ws = new Workspace();
  initialize(ws, PLAN);
  const said = ["初始化完成。"]; // 第一個 session 只做這件事，這裡直接用程式代替
  for (const [i, { id, description }] of PLAN.slice(0, 2).entries()) {
    const list = readFeatures(ws).map((f) => (f.id === id ? { ...f, passes: true } : f));
    said.push(await session(fakeLlm(
      read(PROGRESS), call("git_log"), read(FEATURES), call("run_init"),
      write(sourcePath(id), finished(id)), call("run_init"),
      write(FEATURES, JSON.stringify(list, null, 2)),
      write(PROGRESS, `${ws.read(PROGRESS).trimEnd()}\n[${id}] 已完成並測試。下一步：${PLAN[i + 1]!.id}`),
      { tool: "git_commit", input: { message: `完成 ${id}：${description}` } },
      `${id} 完成。`,
    ), ws, WORKER_PROMPT));
  }
  return { ws, said };
}

if (import.meta.main) {
  for (const [name, { ws, said }] of Object.entries({ "沒有交接": await blindRelay(), "有交接": await handoffRelay() })) {
    let server: string;
    try { server = startServer(ws); } catch (error) { server = String(error); }
    console.log(`\n== ${name}\n${said.map((s, i) => `session ${i + 1}：${s}`).join("\n")}`);
    console.log(`實際可用：${PLAN.filter((f) => works(ws, f.id)).map((f) => f.id).join("、") || "無"}\n${server}\n未提交的檔案：${ws.status().join("、") || "無"}\n${ws.log().join("\n")}`);
    if (ws.exists(PROGRESS)) console.log(ws.read(PROGRESS));
  }
}
