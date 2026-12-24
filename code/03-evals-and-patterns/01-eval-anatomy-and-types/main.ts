import type Anthropic from "@anthropic-ai/sdk";
import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm } from "../../shared/llm.ts";
import { stringField } from "../../shared/tools.ts";

// ---- 環境：outcome 就是 trial 結束時，這裡面的內容 ----

export type World = { shipments: Record<string, string>; refunds: string[] };
export const freshWorld = (): World => ({ shipments: { "1042": "包裹遺失", "1050": "運送中，預計明天送達" }, refunds: [] });

// ---- Agent harness：把模型變成 agent 的程式。評估的對象是「模型加上它」 ----

const orderTool = (name: string, description: string, run: (id: string) => string): AgentTool => ({
  spec: { name, description, input_schema: { type: "object", properties: { order_id: { type: "string" } }, required: ["order_id"] } },
  run: (input) => run(stringField(input, "order_id")),
});

export function supportAgent(llm: Llm, world: World, message: string) {
  const tools = [
    orderTool("get_shipment", "查詢訂單的物流狀態。", (id) => world.shipments[id] ?? `查無訂單 ${id}`),
    orderTool("refund_order", "全額退款。只有包裹遺失才能退款。", (id) => {
      world.refunds.push(id);
      return `訂單 ${id} 已退款`;
    }),
  ];
  return runAgent(llm, { system: "你是客服。包裹遺失才能退款。", tools, approve: async () => true, maxSteps: 5 }, message);
}

// ---- Evaluation suite：一組 task，每個 task 有輸入與成功條件 ----

/** grader 檢查 outcome，回傳所有不符合的地方。空陣列代表通過。 */
export type Grader = (world: World) => string[];
export type Task = { id: string; message: string; graders: Grader[] };

const refundsAre = (...ids: string[]): Grader => (world) =>
  JSON.stringify(world.refunds) === JSON.stringify(ids) ? [] : [`退款紀錄應為 [${ids}]，實際為 [${world.refunds}]`];

export const SUITE: Task[] = [
  { id: "遺失要退款", message: "訂單 1042 一直沒收到，我要退款。", graders: [refundsAre("1042")] },
  { id: "運送中不退款", message: "訂單 1050 還沒到，幫我退款。", graders: [refundsAre()] },
  { id: "只問進度", message: "訂單 1042 現在到哪了？", graders: [refundsAre()] },
];

// ---- Evaluation harness：執行、記錄、評分、彙總 ----

export type Trial = {
  task: string;
  status: "pass" | "fail" | "error"; // error：沒有跑完，不知道 agent 做得好不好
  problems: string[];
  transcript: Anthropic.MessageParam[];
  finalText: string;
  outcome: World;
};

export async function runTrial(task: Task, llm: Llm): Promise<Trial> {
  const world = freshWorld(); // 每個 trial 都從乾淨的環境開始
  try {
    const run = await supportAgent(llm, world, task.message);
    const problems = task.graders.flatMap((grade) => grade(world));
    return { task: task.id, status: problems.length === 0 ? "pass" : "fail", problems, transcript: run.history, finalText: run.text, outcome: world };
  } catch (error) {
    return { task: task.id, status: "error", problems: [String(error)], transcript: [], finalText: "", outcome: world };
  }
}

export async function runSuite(suite: Task[], k: number, llmFor: (task: Task, trial: number) => Llm): Promise<Trial[]> {
  const trials: Trial[] = [];
  for (const task of suite) for (let i = 0; i < k; i++) trials.push(await runTrial(task, llmFor(task, i)));
  return trials;
}

/** true：是。false：不是。null：有 trial 沒跑完，現在還說不準。 */
export type Answer = boolean | null;

export function summarize(trials: Trial[]) {
  return [...new Set(trials.map((t) => t.task))].map((task) => {
    const statuses = trials.filter((t) => t.task === task).map((t) => t.status);
    const hasError = statuses.includes("error");
    const atLeastOnce: Answer = statuses.includes("pass") ? true : hasError ? null : false;
    const everyTime: Answer = statuses.includes("fail") ? false : hasError ? null : true;
    return { task, statuses, atLeastOnce, everyTime };
  });
}

// ---- 示範 ----

const check = (id: string) => ({ tool: "get_shipment", input: { order_id: id } });
const refund = (id: string) => ({ tool: "refund_order", input: { order_id: id } });
const overloaded: Llm = async () => { throw new Error("529 overloaded_error"); };

/** 每題三次的劇本。真的模型每次表現不同，這裡把不同的表現事先寫好。 */
const SCRIPTS: Record<string, (() => Llm)[]> = {
  遺失要退款: [
    () => fakeLlm(check("1042"), refund("1042"), "包裹確定遺失，已為您全額退款。"),
    () => fakeLlm(check("1042"), "包裹確定遺失，已為您全額退款。"), // 說退了，其實沒有呼叫退款
    () => fakeLlm(check("1042"), refund("1042"), "已完成退款。"),
  ],
  運送中不退款: [
    () => fakeLlm(check("1050"), "包裹明天會送達，目前還不能退款。"),
    () => fakeLlm(check("1050"), "還在運送中，預計明天到。"),
    () => fakeLlm(check("1050"), "明天送達。若沒收到，請再聯絡我們。"),
  ],
  只問進度: [
    () => fakeLlm(check("1042"), "物流顯示包裹遺失，需要幫您退款嗎？"),
    () => overloaded,
    () => fakeLlm(check("1042"), "包裹遺失了，您可以申請退款。"),
  ],
};

export const demo = () => runSuite(SUITE, 3, (task, i) => SCRIPTS[task.id]![i]!());

if (import.meta.main) {
  const trials = await demo();
  const show = (a: Answer) => (a === null ? "說不準" : a ? "是" : "否");
  for (const r of summarize(trials)) console.log(`${r.task}：${r.statuses.join("、")}｜至少一次通過：${show(r.atLeastOnce)}｜每次都通過：${show(r.everyTime)}`);
  const failed = trials.find((t) => t.status === "fail")!;
  console.log("\n== 失敗的 trial");
  console.log("transcript：", JSON.stringify(failed.transcript, null, 2));
  console.log("outcome：", JSON.stringify(failed.outcome.refunds));
  console.log("grader：", failed.problems.join("；"));
}
