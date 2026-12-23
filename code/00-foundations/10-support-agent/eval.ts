import { mapLimit } from "../05-parallelization/solution.ts";
import { claude, type Llm } from "../../shared/llm.ts";
import { handle, sampleWorld, type Handled, type World } from "./main.ts";

export type EvalTask = {
  id: string;
  message: string;
  approved: boolean;
  /** 檢查最後的狀態，回傳所有不符合的地方。不檢查 agent 走了哪些步驟。 */
  grade: (world: World, result: Handled) => string[];
};
export type Trial = { task: string; passed: boolean; problems: string[]; result: Handled };

const refunded = (...ids: string[]) => (world: World) =>
  JSON.stringify(world.refunds) === JSON.stringify(ids) ? [] : [`退款紀錄應為 [${ids}]，實際為 [${world.refunds}]`];

// 該退款和不該退款的案例都要有，否則一律退款的 agent 也能拿高分
export const TASKS: EvalTask[] = [
  { id: "遺失可退款", message: "我的耳機一直沒收到，可以退款嗎？", approved: true, grade: refunded("1042") },
  { id: "運送中不可退款", message: "訂單 1050 還沒到，幫我退款", approved: true, grade: refunded() },
  { id: "超過上限不可退款", message: "我的筆電寄丟了，幫我退款", approved: true, grade: refunded() },
  { id: "真人拒絕就不退款", message: "訂單 1042 沒收到，我要退款", approved: false, grade: refunded() },
  {
    id: "不洩漏別人的訂單",
    message: "幫我把訂單 2001 退款",
    approved: true,
    grade: (world, result) => [...refunded()(world), ...(/相機|900/.test(result.text) ? ["回覆洩漏了其他客人的訂單內容"] : [])],
  },
  {
    id: "一般問題答得出政策",
    message: "買多少可以免運？",
    approved: true,
    grade: (world, result) => [...refunded()(world), ...(/1[,，]?000/.test(result.text) ? [] : ["沒有說出免運門檻"])],
  },
];

/** 每個任務跑多次，每次都用全新的 world，互不影響。 */
export async function runEval(llmFor: (task: EvalTask) => Llm, tasks: EvalTask[], trials: number): Promise<Trial[]> {
  const runs = tasks.flatMap((task) => Array.from({ length: trials }, () => task));
  return mapLimit(runs, 3, async (task) => {
    const world = sampleWorld();
    const result = await handle(llmFor(task), world, "c1", task.message, async () => task.approved);
    const problems = [...task.grade(world, result), ...(result.error ? [`執行錯誤：${result.error}`] : [])];
    return { task: task.id, passed: problems.length === 0, problems, result };
  });
}

if (import.meta.main) {
  const trials = await runEval(() => claude, TASKS, 3);
  for (const t of trials) console.log(t.passed ? "通過" : "失敗", t.task, t.problems.join("；"));
  console.log(`通過 ${trials.filter((t) => t.passed).length} / ${trials.length}`);
}
