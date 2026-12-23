import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import { stringField } from "../../shared/tools.ts";
import { Workspace } from "../../shared/workspace.ts";

export const LIST = "feature_list.json";
/** 欄位沿用原文的格式，另外加上 id 方便指定。 */
export type Feature = { id: string; category: string; description: string; steps: string[]; passes: boolean };

export const readList = (ws: Workspace): Feature[] => JSON.parse(ws.read(LIST)) as Feature[];
export const writeList = (ws: Workspace, list: Feature[]): void => ws.write(LIST, JSON.stringify(list, null, 2));

/** 端到端驗證：像使用者一樣走完 steps，回傳哪裡不對。undefined 代表通過。 */
export type Verify = (ws: Workspace, feature: Feature) => string | undefined;

// ---- 示範專案：每個功能有自己的檔案，但共用同一份資料表欄位 ----

const SCHEMA = "src/schema.json";
const NEEDS: Record<string, string> = { create: "order_id", status: "state", download: "url", expire: "expires_at" };
const feature = (id: string, description: string, steps: string[]): Feature => ({ id, category: "functional", description, steps, passes: false });
export const FEATURES: Feature[] = [
  feature("create", "使用者可以建立匯出工作", ["選擇日期範圍", "按下「匯出」", "確認畫面顯示工作編號"]),
  feature("status", "使用者可以查詢匯出進度", ["打開工作頁", "確認進度會更新"]),
  feature("download", "完成後可以下載檔案", ["等待工作完成", "按下「下載」", "確認檔案內容正確"]),
  feature("expire", "七天後檔案自動失效", ["把時間調到七天後", "按下「下載」", "確認顯示已過期"]),
];

/** 只看檔案在不在，相當於只跑單元測試。看不出功能之間互相影響。 */
export const unitCheck = (ws: Workspace, id: string): boolean => ws.exists(`src/${id}.ts`);

/** 走完整個流程：檔案要在，資料表也要有它需要的欄位。 */
export const verifyEndToEnd: Verify = (ws, { id }) => {
  if (!unitCheck(ws, id)) return `${id}：找不到這個功能`;
  const columns = ws.exists(SCHEMA) ? (JSON.parse(ws.read(SCHEMA)) as string[]) : [];
  return columns.includes(NEEDS[id]!) ? undefined : `${id}：執行時出錯，資料表沒有 ${NEEDS[id]} 欄位`;
};

export function startProject(): Workspace {
  const ws = new Workspace();
  writeList(ws, FEATURES);
  ws.write(SCHEMA, "[]");
  ws.commit("初始化");
  return ws;
}

// ---- 工具 ----

const writeFile = (ws: Workspace): AgentTool => ({
  spec: { name: "write_file", description: "寫入一個檔案，會覆蓋原本的內容。", input_schema: { type: "object", properties: { path: { type: "string" }, text: { type: "string" } }, required: ["path", "text"] } },
  run: (input) => {
    ws.write(stringField(input, "path"), stringField(input, "text"));
    return "已寫入";
  },
});

/**
 * 唯一能把 passes 改成 true 的方法。參數只有 id，所以模型沒有機會改到規格（M0-09 的防呆）。
 * 目標和所有已通過的功能都要驗證，全部通過才寫入並建立 checkpoint，否則還原。
 */
export function markPassing(ws: Workspace, verify: Verify): AgentTool {
  return {
    spec: {
      name: "feature_mark_passing",
      description: "驗證一項功能，通過就標記完成並建立 checkpoint。沒通過會還原所有未提交的變更，並說明原因。",
      input_schema: { type: "object", properties: { id: { type: "string", description: `${LIST} 裡的 id，例如 create` } }, required: ["id"] },
    },
    run: (input) => {
      const id = stringField(input, "id");
      const list = readList(ws);
      if (!list.some((f) => f.id === id)) throw new Error(`沒有 ${id}。可用的 id：${list.map((f) => f.id).join("、")}`);
      const problems = list.filter((f) => f.passes || f.id === id).map((f) => verify(ws, f)).filter((p) => p !== undefined);
      if (problems.length) {
        ws.reset();
        throw new Error(`沒有通過，已還原到上一個 checkpoint。${problems.join("；")}`);
      }
      writeList(ws, list.map((f) => (f.id === id ? { ...f, passes: true } : f)));
      ws.commit(`完成 ${id}`);
      return `${id} 通過，已建立 checkpoint`;
    },
  };
}

// ---- 兩種做法 ----

const write = (path: string, text: string) => ({ tool: "write_file", input: { path, text } });
const code = (id: string) => write(`src/${id}.ts`, `export function ${id}() {}`);
const columns = (...ids: string[]) => write(SCHEMA, JSON.stringify(ids.map((id) => NEEDS[id])));
const approve = async () => true;

/** 一次做四項，各自覆蓋資料表欄位，再自己把清單全部改成通過。 */
export async function bigBang() {
  const ws = startProject();
  const steps = FEATURES.flatMap(({ id }) => [code(id), columns(id)]);
  const llm = fakeLlm(...steps, write(LIST, JSON.stringify(FEATURES.map((f) => ({ ...f, passes: true })))), "四項功能都完成了。");
  await runAgent(llm, { system: "你是 coding agent。", tools: [writeFile(ws)], approve, maxSteps: 20 }, "完成所有功能。");
  return { ws, history: [] as string[] };
}

/** 一次一項。做 status 時犯了同樣的錯，被驗證擋下並還原，修正後才繼續。 */
export async function incremental() {
  const ws = startProject();
  const mark = (id: string) => ({ tool: "feature_mark_passing", input: { id } });
  const scripts = [
    [code("create"), columns("create"), mark("create"), "create 完成。"],
    [code("status"), columns("status"), mark("status"), code("status"), columns("create", "status"), mark("status"), "status 完成。"],
    [code("download"), columns("create", "status", "download"), mark("download"), "download 完成。"],
    [code("expire"), columns("create", "status", "download", "expire"), mark("expire"), "expire 完成。"],
  ];
  const history: string[] = [];
  for (const script of scripts) {
    const result = await runAgent(fakeLlm(...script), { system: "你是 coding agent。", tools: [writeFile(ws), markPassing(ws, verifyEndToEnd)], approve }, "完成下一項功能，只做一項。");
    for (const m of result.history) if (m.role === "user" && typeof m.content !== "string") for (const b of m.content) if (b.type === "tool_result" && !String(b.content).includes("已寫入")) history.push(String(b.content));
  }
  return { ws, history };
}

export function score(ws: Workspace) {
  const list = readList(ws);
  return {
    claimed: list.filter((f) => f.passes).length,
    unit: list.filter((f) => unitCheck(ws, f.id)).length,
    actual: list.filter((f) => verifyEndToEnd(ws, f) === undefined).length,
    total: list.length,
  };
}

if (import.meta.main) {
  for (const [name, { ws, history }] of Object.entries({ "一次全做": await bigBang(), "逐項推進": await incremental() })) {
    console.log(`\n== ${name}`, score(ws));
    console.log(readList(ws).map((f) => verifyEndToEnd(ws, f) ?? `${f.id}：正常`).join("\n"));
    if (history.length) console.log(`過程：\n${history.join("\n")}`);
    console.log(ws.log().join("\n"));
  }
}
