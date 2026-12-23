import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";
import { Workspace } from "../../shared/workspace.ts";

// ---- 三個角色之間只用檔案溝通 ----

export const SPEC = "spec.json"; // planner 寫，另外兩個讀
export const reviewPath = (sprint: string, round: number) => `qa/${sprint}-${round}.json`; // 程式依 evaluator 的結論寫入
export type Sprint = { id: string; goal: string };
export type Spec = { product: string; sprints: Sprint[] };
export type Review = { verdict: "pass" | "fail"; findings: string[] };

// ---- 示範的「應用程式」：每一頁是一個 JSON 檔，寫著按鈕，以及按下去執行什麼 ----

const HANDLERS: Record<string, string> = { create_job: "畫面顯示工作編號 J-1", download_file: "瀏覽器下載了 orders.csv" };
export const pagePath = (id: string) => `app/${id}.json`;
export const page = (button: string, onClick: string | null) => JSON.stringify({ button, onClick });

/** 模擬使用者按下按鈕。代替真的瀏覽器：只看得到有沒有反應，看不到版面與美感。 */
export function click(ws: Workspace, label: string): string {
  const pages = ws.list("app/").map((p) => JSON.parse(ws.read(p)) as { button: string; onClick: string | null });
  const found = pages.find((p) => p.button === label);
  if (!found) return `畫面上沒有「${label}」按鈕`;
  return HANDLERS[found.onClick ?? ""] ?? `按下「${label}」，沒有任何反應`;
}

// ---- 每個角色的工具不同，權限由程式決定，不是靠 prompt 約定 ----

const text = (name: string) => ({ [name]: { type: "string" } });
const readFile = (ws: Workspace): AgentTool => ({
  spec: { name: "read_file", description: "讀取一個檔案。", input_schema: { type: "object", properties: text("path"), required: ["path"] } },
  run: (input) => ws.read(stringField(input, "path")),
});
const writeApp = (ws: Workspace): AgentTool => ({
  spec: { name: "write_file", description: "寫入 app/ 底下的檔案。規格與驗收結果不能修改。", input_schema: { type: "object", properties: { ...text("path"), ...text("text") }, required: ["path", "text"] } },
  run: (input) => {
    const path = stringField(input, "path");
    if (!/^app\/[\w-]+\.json$/.test(path)) throw new Error(`只能寫入 app/ 底下的 .json，不能寫 ${path}`);
    ws.write(path, stringField(input, "text"));
    return "已寫入";
  },
});
const clickTool = (ws: Workspace, clicked: string[]): AgentTool => ({
  spec: { name: "click", description: "在執行中的應用程式按下一個按鈕，回傳畫面的變化。", input_schema: { type: "object", properties: text("label"), required: ["label"] } },
  run: (input) => {
    const label = stringField(input, "label");
    clicked.push(label);
    return click(ws, label);
  },
});

// ---- 三個角色 ----

export const PLANNER = "你是產品規劃者。把一句需求展開成產品規格，拆成依序進行的 sprint。寫清楚使用者能做到什麼，不要指定實作細節。";
export const GENERATOR = "你是工程師。這次只做指定的 sprint。收到驗收意見時，逐項修正。";
export const EVALUATOR = `你是嚴格的驗收人員，成果不是你寫的。像使用者一樣實際操作，不要只讀程式碼。
找到問題就列出來，不要替它找理由。最後只輸出 JSON：{"verdict":"pass" 或 "fail","findings":["操作了什麼、預期什麼、實際看到什麼"]}`;

const SPEC_SCHEMA = {
  type: "object",
  properties: {
    product: { type: "string" },
    sprints: { type: "array", items: { type: "object", properties: { ...text("id"), ...text("goal") }, required: ["id", "goal"], additionalProperties: false } },
  },
  required: ["product", "sprints"],
  additionalProperties: false,
};

export async function plan(llm: Llm, ws: Workspace, request: string): Promise<Spec> {
  const spec = (await askJson(llm, PLANNER, request, SPEC_SCHEMA)) as Spec;
  if (!Array.isArray(spec.sprints) || spec.sprints.length === 0) throw new Error("規格裡沒有任何 sprint");
  ws.write(SPEC, JSON.stringify(spec, null, 2));
  ws.commit("規格");
  return spec;
}

const approve = async () => true;

export async function generate(llm: Llm, ws: Workspace, sprint: Sprint, lastReview?: string): Promise<void> {
  const task = `讀 ${SPEC}，完成 sprint「${sprint.id}」：${sprint.goal}` + (lastReview ? `\n上一輪沒有通過，意見在 ${lastReview}，請先讀取再修正。` : "");
  await runAgent(llm, { system: GENERATOR, tools: [readFile(ws), writeApp(ws)], approve }, task);
}

/** 每次都是新的歷史，所以 evaluator 看不到 generator 的說法，只看得到成果。 */
export async function evaluate(llm: Llm, ws: Workspace, sprint: Sprint): Promise<Review> {
  const clicked: string[] = [];
  const result = await runAgent(llm, { system: EVALUATOR, tools: [readFile(ws), clickTool(ws, clicked)], approve }, `驗收 sprint「${sprint.id}」：${sprint.goal}`);
  const review = JSON.parse(result.text) as Review;
  if (!["pass", "fail"].includes(review.verdict) || !Array.isArray(review.findings)) throw new Error("驗收結果格式錯誤");
  // 有沒有操作由程式記錄，不聽 evaluator 自己說
  if (clicked.length === 0) return { verdict: "fail", findings: ["evaluator 沒有實際操作，這次驗收不算數"] };
  return review;
}

export type Llms = { planner: Llm; generator: Llm; evaluator: Llm };

export async function buildApp(llms: Llms, request: string, maxRounds = 3) {
  const ws = new Workspace();
  const log: string[] = [];
  const spec = await plan(llms.planner, ws, request);
  for (const sprint of spec.sprints) {
    let passed = false;
    for (let round = 1; round <= maxRounds && !passed; round++) {
      await generate(llms.generator, ws, sprint, round > 1 ? reviewPath(sprint.id, round - 1) : undefined);
      const review = await evaluate(llms.evaluator, ws, sprint);
      ws.write(reviewPath(sprint.id, round), JSON.stringify(review, null, 2));
      passed = review.verdict === "pass" && review.findings.length === 0; // 一邊說通過一邊列問題，不算通過
      log.push(`${sprint.id} 第 ${round} 輪：${passed ? "通過" : `退回，${review.findings.join("；")}`}`);
    }
    if (!passed) return { status: "needs_human" as const, sprint: sprint.id, ws, log };
    ws.commit(`通過 ${sprint.id}`);
  }
  return { status: "complete" as const, ws, log };
}

// ---- 示範 ----

const REQUEST = "做一個訂單匯出頁。";
const PLAN_REPLY = JSON.stringify({
  product: "客服可以自己匯出訂單，不必請工程師撈資料。",
  sprints: [
    { id: "export", goal: "使用者按「匯出」，畫面顯示工作編號" },
    { id: "download", goal: "工作完成後，使用者按「下載」取得檔案" },
  ],
} satisfies Spec);
const write = (id: string, button: string, onClick: string | null) => ({ tool: "write_file", input: { path: pagePath(id), text: page(button, onClick) } });
const press = (label: string) => ({ tool: "click", input: { label } });
const read = (path: string) => ({ tool: "read_file", input: { path } });
const verdict = (...findings: string[]) => JSON.stringify({ verdict: findings.length ? "fail" : "pass", findings } satisfies Review);

/** 對照組：一個 agent 從頭做到尾，再替自己評分。「下載」只有按鈕，沒有接上功能。 */
export async function solo() {
  const ws = new Workspace();
  const llm = fakeLlm(write("export", "匯出", "create_job"), write("download", "下載", null), "兩項功能都完成了，介面完整，操作流暢。");
  const result = await runAgent(llm, { system: "你是工程師。完成後檢查自己的成果。", tools: [readFile(ws), writeApp(ws)], approve }, REQUEST);
  return { ws, said: result.text, requests: llm.requests };
}

/** 實驗組：generator 犯同樣的錯。stubborn 為 true 時，它一直修不好。 */
export async function trio({ stubborn = false } = {}) {
  const stub = write("download", "下載", null);
  const finding = "按「下載」，預期取得檔案，實際沒有任何反應";
  const planner = fakeLlm(PLAN_REPLY);
  const generator = fakeLlm(
    read(SPEC), write("export", "匯出", "create_job"), "export 完成。",
    read(SPEC), stub, "download 完成。",
    ...(stubborn
      ? [2, 3].flatMap((round) => [read(reviewPath("download", round - 1)), stub, "已修正。"])
      : [read(reviewPath("download", 1)), write("download", "下載", "download_file"), "已接上下載功能。"]),
  );
  const evaluator = fakeLlm(
    press("匯出"), verdict(),
    press("下載"), verdict(finding),
    ...(stubborn ? [2, 3].flatMap(() => [press("下載"), verdict(finding)]) : [press("下載"), verdict()]),
  );
  const result = await buildApp({ planner, generator, evaluator }, REQUEST);
  return { ...result, planner, generator, evaluator };
}

/** 不看任何人的說法，實際按一次。 */
export const actual = (ws: Workspace) => ({ 匯出: click(ws, "匯出"), 下載: click(ws, "下載") });

if (import.meta.main) {
  const cost = (requests: unknown[]) => `${requests.length} 次請求，合計約 ${requests.reduce((sum: number, r) => sum + approxTokens(JSON.stringify(r)), 0)} tokens（估算）`;
  const one = await solo();
  console.log(`== 單一 agent\n它說：${one.said}\n實際：`, actual(one.ws), `\n${cost(one.requests)}`);
  for (const stubborn of [false, true]) {
    const three = await trio({ stubborn });
    console.log(`\n== 三個角色${stubborn ? "，但一直修不好" : ""}：${three.status}\n${three.log.join("\n")}\n實際：`, actual(three.ws));
    for (const role of ["planner", "generator", "evaluator"] as const) console.log(`${role}：${cost(three[role].requests)}`);
    console.log(`檔案：${three.ws.list().join("、")}\n${three.ws.log().join("\n")}`);
  }
}
