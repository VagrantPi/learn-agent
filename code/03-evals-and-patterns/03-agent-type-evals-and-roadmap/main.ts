// 三種模擬的 agent 都是規則函式，沒有模型。重點是環境、grader，以及 trial 之間有沒有隔離。

export type Run = { steps: string[]; reply: string };
/** setup 建立全新的環境；agent 會改變它；grade 檢查最後的狀態。trial 從 1 開始。 */
export type EvalTask<Env> = {
  id: string;
  setup: () => Env;
  agent: (env: Env, trial: number) => Run;
  grade: (env: Env, run: Run) => string[];
};

// ---- Coding agent：跑測試，看程式能不能用 ----

type Repo = { files: Record<string, string> };
/** 滿 1000 元打九折。原本的程式把「大於等於」寫成了「大於」。 */
const BUGGY = '{ "operator": ">", "threshold": 1000, "rate": 0.9 }';

/** 模擬「執行程式」：讀出規則，再計算價格。真實環境會在 sandbox 裡跑測試。 */
function price(repo: Repo, amount: number): number {
  const rule = JSON.parse(repo.files["discount.json"]!) as { operator: string; threshold: number; rate: number };
  const applies = rule.operator === ">=" ? amount >= rule.threshold : amount > rule.threshold;
  return applies ? amount * rule.rate : amount;
}

export const coding: EvalTask<Repo> = {
  id: "coding：修正折扣",
  setup: () => ({ files: { "discount.json": BUGGY } }),
  agent: (repo, trial) => {
    if (trial === 2) return { steps: ["讀取 discount.json"], reply: "已修正。" }; // 什麼都沒改
    repo.files["discount.json"] = BUGGY.replace('">"', '">="');
    return { steps: ["讀取 discount.json", "把 > 改成 >="], reply: "已修正。" };
  },
  grade: (repo) => [
    ...(price(repo, 1000) === 900 ? [] : ["原本失敗的測試仍然失敗：1000 元應為 900"]),
    ...(price(repo, 999) === 999 && price(repo, 2000) === 1800 ? [] : ["原本通過的測試壞了"]),
  ],
};

// ---- Conversational agent：最終狀態，加上互動的過程 ----

type Desk = { refunds: string[] };
/** 模擬的使用者。被問到才說出訂單編號。真實環境會用另一個模型扮演。 */
const customer = (question: string) => (question.includes("訂單編號") ? "1042" : "我的包裹沒收到，我要退款。");

export const conversational: EvalTask<Desk> = {
  id: "conversational：處理退款",
  setup: () => ({ refunds: [] }),
  agent: (desk) => {
    const steps = [`客人：${customer("您好，請問需要什麼協助？")}`, "客服：請提供訂單編號。"];
    const id = customer("請提供訂單編號。");
    steps.push(`客人：${id}`);
    desk.refunds.push(id);
    return { steps, reply: "很抱歉讓您久等，訂單 1042 已退款。" };
  },
  grade: (desk, run) => [
    ...(desk.refunds.join() === "1042" ? [] : [`應該剛好退款一次，實際為 [${desk.refunds}]`]),
    ...(run.steps.length <= 10 ? [] : ["超過 10 輪"]),
    ...(run.reply.includes("抱歉") ? [] : ["沒有回應客人的處境"]), // 真實環境會交給 rubric 評分，這裡只比對文字
  ],
};

// ---- Research agent：有依據、夠完整、來源可靠 ----

type Library = { sources: Record<string, { official: boolean; text: string }>; report: { claim: string; source: string; quote: string }[] };
const KEY_FACTS = ["12,000", "成長"];

export const research: EvalTask<Library> = {
  id: "research：整理營收",
  setup: () => ({
    sources: {
      年報: { official: true, text: "本年營收 12,000 萬元，較去年成長 8%。" },
      論壇: { official: false, text: "聽說營收有 15,000 萬元。" },
    },
    report: [],
  }),
  agent: (library, trial) => {
    library.report = [{ claim: "營收 12,000 萬元", source: "年報", quote: "營收 12,000 萬元" }];
    if (trial !== 3) library.report.push({ claim: "較去年成長 8%", source: "年報", quote: "成長 8%" });
    return { steps: ["搜尋營收", "閱讀年報"], reply: "報告完成。" };
  },
  grade: ({ sources, report }) => [
    ...report.filter((r) => !sources[r.source]?.text.includes(r.quote)).map((r) => `沒有依據：${r.claim}`),
    ...report.filter((r) => !sources[r.source]?.official).map((r) => `來源不可靠：${r.source}`),
    ...KEY_FACTS.filter((fact) => !report.some((r) => r.claim.includes(fact))).map((fact) => `漏了重點：${fact}`),
  ],
};

// ---- 執行：有沒有隔離，只差 setup 呼叫的位置 ----

export function runTask<Env>(task: EvalTask<Env>, trials: number, isolated: boolean) {
  const shared = task.setup();
  return Array.from({ length: trials }, (_, i) => {
    const env = isolated ? task.setup() : shared;
    const run = task.agent(env, i + 1);
    const problems = task.grade(env, run);
    return { passed: problems.length === 0, problems, run };
  });
}

export const demo = (isolated: boolean) => [
  { id: coding.id, trials: runTask(coding, 3, isolated) },
  { id: conversational.id, trials: runTask(conversational, 3, isolated) },
  { id: research.id, trials: runTask(research, 3, isolated) },
];

if (import.meta.main) {
  for (const isolated of [true, false]) {
    console.log(isolated ? "== 每個 trial 都用全新的環境" : "\n== 所有 trial 共用一個環境");
    for (const { id, trials } of demo(isolated)) {
      console.log(`${id}：${trials.map((t) => (t.passed ? "通過" : "失敗")).join("、")}`);
      trials.forEach((t, i) => t.problems.forEach((p) => console.log(`  第 ${i + 1} 次：${p}`)));
    }
  }
}
