import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm, Request } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";

const approve = async () => false; // 這課的工具都不需要核准
export const contextTokens = (r: Request): number => approxTokens(JSON.stringify(r));

// ---- 外部筆記：存在 context 外面，reset 之後還在 ----

/** 用 Map 模擬磁碟。正式環境可以換成檔案或資料庫。 */
export type Disk = Map<string, string>;
const NOTES = "NOTES.md";
export const readNotes = (disk: Disk): string => disk.get(NOTES) ?? "（還沒有筆記）";

export function notesAppend(disk: Disk): AgentTool {
  return {
    spec: {
      name: "notes_append",
      description: "在筆記加上一行。每確認一個結論、或決定下一步時就寫，不要等到最後。對話可能隨時重新開始，只有筆記會留下。",
      input_schema: {
        type: "object",
        properties: { line: { type: "string", description: "一行結論，附上依據。例如：[完成] 逾時原因是連線池太小（db.log）" } },
        required: ["line"],
      },
    },
    run: (input) => {
      disk.set(NOTES, [disk.get(NOTES), `- ${stringField(input, "line")}`].filter(Boolean).join("\n"));
      return "已寫入";
    },
  };
}

// ---- Sub-agent：在自己的 context 裡搜尋，只交回摘要 ----

export const SUBAGENT_SYSTEM = "你負責調查一個問題。用工具找出答案，最後只回報結論與依據的檔名，三句話以內。不要貼上原始紀錄。";

/** 對主 agent 來說，sub-agent 只是一個工具：輸入是問題，輸出是摘要。 */
export function researchTool(llm: Llm, tools: AgentTool[]): AgentTool {
  return {
    spec: {
      name: "research",
      description: "把一個獨立的調查交給 sub-agent。它看不到目前的對話，所以 question 要寫出完整的背景與想知道的事。",
      input_schema: {
        type: "object",
        properties: { question: { type: "string", description: "例如：找出 checkout 服務 12/20 逾時的原因，紀錄在 logs/ 底下" } },
        required: ["question"],
      },
    },
    run: async (input) => {
      // runAgent 每次都從新的歷史開始，這就是隔離
      const result = await runAgent(llm, { system: SUBAGENT_SYSTEM, tools, approve }, stringField(input, "question"));
      if (result.status !== "done") throw new Error("調查超過步數上限，沒有結論。請把問題縮小再試一次");
      return result.text;
    },
  };
}

export const LEAD_SYSTEM = "你負責找出事故原因並提出修正。需要翻查大量紀錄時，交給 research。每得到一個結論就寫進筆記。";
/** 每次開始都先讀回筆記，所以重新開始後接得下去。 */
export const leadSystem = (disk: Disk): string => `${LEAD_SYSTEM}\n\n<notes>\n${readNotes(disk)}\n</notes>`;

// ---- 示範資料 ----

const LOG_FACTS: Record<string, string> = {
  "logs/checkout.log": "ERROR 等待資料庫連線逾時（30s）",
  "logs/db.log": "WARN 連線池已滿 20/20",
  "logs/deploy.log": "INFO 12/20 09:58 部署：worker 數量 4 → 16",
};
export const logsRead: AgentTool = {
  spec: {
    name: "logs_read",
    description: "讀取一份紀錄檔的原文。",
    input_schema: { type: "object", properties: { path: { type: "string", description: Object.keys(LOG_FACTS).join("、") } }, required: ["path"] },
  },
  run: (input) => {
    const path = stringField(input, "path");
    const fact = LOG_FACTS[path];
    if (!fact) throw new Error(`沒有 ${path}。可用的檔案：${Object.keys(LOG_FACTS).join("、")}`);
    const noise = Array.from({ length: 80 }, (_, i) => `2026-12-20T10:${String(i % 60).padStart(2, "0")} INFO request handled id=${i} status=200`);
    return [...noise, fact].join("\n");
  },
};

const TASK = "checkout 服務在 12/20 上午開始逾時，找出原因並提出修正。";
const reads = Object.keys(LOG_FACTS).map((path) => ({ tool: "logs_read", input: { path } }));
const FINDING = "原因是連線池太小：部署把 worker 從 4 增加到 16，資料庫連線仍只有 20（deploy.log、db.log）。";
const FIX = "建議把連線池調整為 worker 數量可以負擔的大小，並加上連線池使用率的警示。";

/** 對照組：所有搜尋都發生在同一個 context。 */
export async function singleWindow() {
  const llm = fakeLlm(...reads, FIX);
  await runAgent(llm, { system: LEAD_SYSTEM, tools: [logsRead], approve }, TASK);
  return llm.requests;
}

/** 主 agent 派出 sub-agent，把結論寫進筆記。然後 context 清空，新的主 agent 從筆記接手。 */
export async function isolated() {
  const disk: Disk = new Map();
  const sub = fakeLlm(...reads, FINDING);
  const lead = fakeLlm(
    { tool: "research", input: { question: `${TASK}紀錄在 logs/ 底下。` } },
    { tool: "notes_append", input: { line: `[完成] ${FINDING}` } },
    { tool: "notes_append", input: { line: "[待辦] 提出修正方案" } },
    "原因已確認，接下來提出修正。",
  );
  const tools = [researchTool(sub, [logsRead]), notesAppend(disk)];
  await runAgent(lead, { system: leadSystem(disk), tools, approve }, TASK);

  const resumed = fakeLlm(FIX); // reset：全新的歷史，只有 disk 還在
  const result = await runAgent(resumed, { system: leadSystem(disk), tools, approve }, TASK);
  return { lead: lead.requests, sub: sub.requests, resumed: resumed.requests, disk, answer: result.text };
}

if (import.meta.main) {
  const show = (name: string, requests: Request[]) => {
    const sizes = requests.map(contextTokens);
    console.log(`${name}：${sizes.length} 次請求 [${sizes.join(", ")}]，最大 ${Math.max(...sizes)}，合計 ${sizes.reduce((a, b) => a + b, 0)}`);
  };
  show("單一視窗", await singleWindow());
  const run = await isolated();
  show("主 agent", run.lead);
  show("sub-agent", run.sub);
  show("reset 後的主 agent", run.resumed);
  console.log(`\nNOTES.md\n${readNotes(run.disk)}\n\n${run.answer}`);
}
