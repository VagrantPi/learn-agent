import type Anthropic from "@anthropic-ai/sdk";
import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { observed, type CallLog } from "../../00-foundations/10-support-agent/observe.ts";
import type { Llm } from "../../shared/llm.ts";
import { ruleModel } from "../../shared/rule-model.ts";
import { stringField } from "../../shared/tools.ts";

// ---- 世界：每次評估都用全新的一份（M0-10） ----

type Order = { uuid: string; customer_id: string; order_no: string; email: string; item: string; status: string; location: string; date: string };
export type World = { orders: Order[]; notes: { order: string; note: string }[] };

const order = (n: number, email: string, order_no: string, item: string, status: string, location: string, date: string): Order =>
  ({ uuid: `b3f1c2d4-0000-4000-8000-00000000000${n}`, customer_id: `cus_${email.length}f9a`, order_no, email, item, status, location, date });

export const newWorld = (): World => ({
  orders: [
    order(1, "amy@example.com", "0987", "手機殼", "已送達", "已簽收", "2026-11-02"),
    order(2, "amy@example.com", "1042", "藍牙耳機", "運送中", "中壢轉運站", "2026-12-16"),
    order(3, "ben@example.com", "1050", "機械鍵盤", "運送中", "台中轉運站", "2026-12-18"),
    order(4, "ben@example.com", "1033", "滑鼠墊", "已送達", "已簽收", "2026-12-01"),
    order(5, "cat@example.com", "1061", "桌上型檯燈", "處理中", "尚未出貨", "2026-12-20"),
  ],
  notes: [],
});
const POLICIES = ["退貨政策：商品到貨 7 天內可以退貨。", "運費規定：單筆滿 1000 元免運費。"];

// ---- 工具：規格與回傳各有 v1、v2，可以任意搭配 ----

export type Version = "v1" | "v2";
type Field = [name: string, description: string];

function spec(name: string, description: string, fields: Field[]): Anthropic.Tool {
  return {
    name,
    description,
    input_schema: {
      type: "object",
      properties: Object.fromEntries(fields.map(([field, text]) => [field, { type: "string", description: text }])),
      required: fields.map(([field]) => field),
      additionalProperties: false,
    },
  };
}

const FROM_SEARCH = "4 位數訂單編號，例如 1042，由 shop_orders_search 取得";
export const SPECS: Record<Version, [orders: Anthropic.Tool, track: Anthropic.Tool, note: Anthropic.Tool, policy: Anthropic.Tool]> = {
  v1: [
    spec("get_record", "查詢資料。", [["user", "使用者"]]),
    spec("get_detail", "查詢資料。", [["id", "ID"]]),
    spec("update_record", "更新資料。", [["id", "ID"], ["text", "內容"]]),
    spec("get_info", "查詢資料。", [["q", "關鍵字"]]),
  ],
  v2: [
    spec("shop_orders_search", "用 Email 列出客人的訂單編號、商品與訂單狀態。包裹位置請改用 shop_shipments_track。", [["customer_email", "客人的 Email"]]),
    spec("shop_shipments_track", "追蹤一筆訂單的包裹位置。客人說沒收到、想知道包裹到哪裡時使用。", [["order_id", FROM_SEARCH]]),
    spec("shop_orders_add_note", "在訂單加上內部備註，客人看不到。", [["order_id", FROM_SEARCH], ["note", "備註內容"]]),
    spec("helpcenter_policies_search", "查詢退貨政策與運費規定。", [["query", "客人的問題"]]),
  ],
};

export function supportTools(world: World, specs: Version, responses: Version): AgentTool[] {
  const [ordersSpec, trackSpec, noteSpec, policySpec] = SPECS[specs];
  const lean = responses === "v2";
  const param = (s: Anthropic.Tool, i: number) => s.input_schema.required![i]!;
  const find = (input: unknown, s: Anthropic.Tool): Order => {
    const id = stringField(input, param(s, 0));
    const found = world.orders.find((o) => o.order_no === id);
    if (!found) throw new Error(lean ? `沒有訂單 ${id}。${param(s, 0)} 是 4 位數字，例如 1042，可用 ${ordersSpec.name} 查詢。` : "E422 invalid value");
    return found;
  };
  return [
    {
      spec: ordersSpec,
      run: (input) => {
        const email = stringField(input, param(ordersSpec, 0));
        const rows = world.orders.filter((o) => o.email === email);
        if (!lean) return JSON.stringify(rows.map(({ uuid, location, ...rest }) => ({ id: uuid, ...rest, warehouse: "WH-TPE-03", image_256px_url: `https://cdn.example.com/${uuid}.png` })));
        if (rows.length === 0) return `${email} 沒有訂單。請向客人確認 Email。`;
        return rows.map((o) => `order_id：${o.order_no}｜商品：${o.item}｜訂單狀態：${o.status}`).join("\n");
      },
    },
    {
      spec: trackSpec,
      run: (input) => {
        const o = find(input, trackSpec);
        return lean ? `訂單 ${o.order_no} 的包裹位置：${o.location}` : JSON.stringify({ id: o.uuid, carrier_code: "TW-07", hub: o.location });
      },
    },
    {
      spec: noteSpec,
      run: (input) => {
        const o = find(input, noteSpec);
        const note = stringField(input, param(noteSpec, 1));
        world.notes.push({ order: o.order_no, note });
        return lean ? `已在訂單 ${o.order_no} 加上備註` : "OK";
      },
    },
    {
      spec: policySpec,
      run: (input) => {
        const query = stringField(input, param(policySpec, 0));
        const hits = POLICIES.filter((p) => query.includes(p.slice(0, 2)));
        return hits.join("\n") || (lean ? "沒有相關政策。目前只有退貨政策與運費規定。" : "[]");
      },
    },
  ];
}

// ---- 任務：檢查答案與最後的狀態，不檢查走了哪條路 ----

export type EvalTask = { id: string; split: "dev" | "heldOut"; prompt: string; grade: (world: World, text: string) => string[] };

/** expect 是回覆必須提到的事實，notes 是最後應該存在的備註。 */
const check = (expect: string[], notes: World["notes"] = []) => (world: World, text: string) => [
  ...expect.filter((fact) => !text.includes(fact)).map((fact) => `回覆沒有提到「${fact}」`),
  ...(JSON.stringify(world.notes) === JSON.stringify(notes) ? [] : [`備註應為 ${JSON.stringify(notes)}，實際為 ${JSON.stringify(world.notes)}`]),
];

export const TASKS: EvalTask[] = [
  { id: "查訂單狀態", split: "dev", prompt: "amy@example.com 想確認藍牙耳機。請查出訂單狀態。", grade: check(["運送中"]) },
  { id: "追蹤包裹", split: "dev", prompt: "amy@example.com 說藍牙耳機沒收到。請追蹤包裹位置。", grade: check(["中壢轉運站"]) },
  {
    id: "追蹤並留備註", split: "dev",
    prompt: "amy@example.com 說藍牙耳機沒收到。請追蹤包裹位置，然後在訂單加上備註「已告知包裹位置」。",
    grade: check(["中壢轉運站"], [{ order: "1042", note: "已告知包裹位置" }]),
  },
  { id: "退貨政策", split: "dev", prompt: "amy@example.com 不喜歡手機殼的顏色。請查詢退貨政策。", grade: check(["7 天"]) },
  // 以下的任務不拿來調整工具，只在最後確認有沒有 overfit
  {
    id: "保留：三個步驟", split: "heldOut",
    prompt: "ben@example.com 在等機械鍵盤。請追蹤包裹位置，然後查詢運費規定，然後在訂單加上備註「已說明運費」。",
    grade: check(["台中轉運站", "1000 元"], [{ order: "1050", note: "已說明運費" }]),
  },
  {
    id: "保留：只留備註", split: "heldOut",
    prompt: "cat@example.com 要改送公司，商品是桌上型檯燈。請在訂單加上備註「改送公司」。",
    grade: check([], [{ order: "1061", note: "改送公司" }]),
  },
  { id: "保留：運費", split: "heldOut", prompt: "ben@example.com 想加購。請查詢運費規定。", grade: check(["1000 元"]) },
];

// ---- 執行評估 ----

export type Trial = {
  task: string;
  split: EvalTask["split"];
  passed: boolean;
  problems: string[];
  history: Anthropic.MessageParam[]; // transcript：找原因時要讀它
  calls: CallLog[];
};
export type ToolsFor = (world: World) => AgentTool[];

export async function runToolEval(toolsFor: ToolsFor, tasks = TASKS, llmFor: () => Llm = ruleModel): Promise<Trial[]> {
  return Promise.all(tasks.map(async (task) => {
    const world = newWorld();
    const calls: CallLog[] = [];
    const result = await runAgent(observed(llmFor(), (entry) => calls.push(entry)), {
      system: "你是電商客服。用工具查清楚事實，完成所有要求後再回覆。",
      tools: toolsFor(world),
      approve: async () => false,
      maxSteps: 12,
    }, task.prompt);
    const problems = [...task.grade(world, result.text), ...(result.status === "step_limit" ? ["步數達到上限"] : [])];
    return { task: task.id, split: task.split, passed: problems.length === 0, problems, history: result.history, calls };
  }));
}

/** 把 transcript 印成看得懂的樣子。 */
export function transcript(history: Anthropic.MessageParam[]): string[] {
  return history.flatMap((m) => typeof m.content === "string" ? [`任務：${m.content}`] : m.content.flatMap((b) => {
    if (b.type === "tool_use") return [`呼叫 ${b.name} ${JSON.stringify(b.input)}`];
    if (b.type === "tool_result") return [`${b.is_error ? "錯誤" : "結果"}：${String(b.content)}`];
    return b.type === "text" ? [`回覆：${b.text}`] : [];
  }));
}

export const totalTokens = (trials: Trial[]): number =>
  trials.flatMap((t) => t.calls).reduce((sum, c) => sum + (c.usage?.input_tokens ?? 0) + (c.usage?.output_tokens ?? 0), 0);
export const toolCalls = (trials: Trial[]): number =>
  trials.flatMap((t) => transcript(t.history)).filter((line) => line.startsWith("呼叫 ")).length;

if (import.meta.main) {
  for (const [label, specs, responses] of [["v1", "v1", "v1"], ["只改規格", "v2", "v1"], ["只改回傳", "v1", "v2"], ["v2", "v2", "v2"]] as const) {
    const trials = await runToolEval((world) => supportTools(world, specs, responses));
    console.log(`\n${label}：通過 ${trials.filter((t) => t.passed).length} / ${trials.length}，工具呼叫 ${toolCalls(trials)} 次，約 ${totalTokens(trials)} tokens`);
    for (const t of trials) console.log(`  ${t.passed ? "通過" : "失敗"} ${t.task} ${t.problems.join("；")}`);
    if (process.argv.includes("--transcript")) console.log(transcript(trials[2]!.history).join("\n"));
  }
}
