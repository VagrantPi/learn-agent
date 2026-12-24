import { fakeLlm } from "../../shared/fake.ts";
import { ask } from "../../shared/llm.ts";

// 兩份提案，同一個目標：讓員工更快處理內部工單。一份只有 demo，一份準備好上線。
// 案例、數字與公司都是虛構的示範值。

export type Proposal = {
  name: string;
  goal: { metric: string; baseline: number; target: number } | null; // 完成的定義，要有現況和目標
  simplerOption: string | null; // 考慮過、但不夠用的非 AI 做法
  limits: { p95Ms: number; costMicro: number } | null; // 每次請求的延遲與費用上限
  highRiskActions: { name: string; approval: boolean; permission: string }[];
  evals: { passed: number; total: number; minPassed: number; securityPassed: boolean } | null;
  rollback: string | null; // 出事時怎麼退回去
};

export const demoOnly: Proposal = {
  name: "只有 demo 的版本",
  goal: null, // 「讓大家更有效率」沒有數字，等於沒有
  simplerOption: null,
  limits: null,
  highRiskActions: [{ name: "關閉工單", approval: false, permission: "管理員的共用帳號" }],
  evals: null,
  rollback: null,
};

export const ready: Proposal = {
  name: "準備好的版本",
  goal: { metric: "找到相關文件的中位時間（分鐘）", baseline: 12, target: 4 },
  simplerOption: "改善關鍵字搜尋：試過，員工的說法和文件用詞不同，40 題只找到 17 題",
  limits: { p95Ms: 5000, costMicro: 20_000 },
  highRiskActions: [{ name: "關閉工單", approval: true, permission: "提出要求的員工自己的權限" }],
  evals: { passed: 37, total: 40, minPassed: 36, securityPassed: true },
  rollback: "關掉功能開關，回到原本的搜尋頁",
};

/** 六步各問一個問題。回傳 true 代表這一步有交代。 */
export const STEPS: { step: string; question: string; check: (p: Proposal) => boolean }[] = [
  { step: "1 目標", question: "成功是從多少變成多少？", check: (p) => p.goal !== null && p.goal.baseline !== p.goal.target },
  { step: "2 上限", question: "最慢多久、最多花多少？", check: (p) => p.limits !== null },
  { step: "3 架構", question: "更簡單的做法為什麼不夠？", check: (p) => p.simplerOption !== null },
  { step: "4 邊界", question: "高風險動作有沒有核准，用誰的權限？", check: (p) => p.highRiskActions.every((a) => a.approval && !a.permission.includes("共用")) },
  { step: "5 評估", question: "離線評估與安全檢查通過了嗎？", check: (p) => p.evals !== null && p.evals.passed >= p.evals.minPassed && p.evals.securityPassed },
  { step: "6 退路", question: "出事時怎麼退回去？", check: (p) => p.rollback !== null },
];

/** 任何一步沒過就不上線。不打總分，才不會被其他步驟蓋掉。 */
export function gate(proposal: Proposal): { ready: boolean; gaps: string[] } {
  const gaps = STEPS.filter(({ check }) => !check(proposal)).map(({ step, question }) => `${step}：${question}`);
  return { ready: gaps.length === 0, gaps };
}

/** 對照：請模型看過 demo 之後給意見。它的回答是寫好的劇本。 */
export const askModel = () =>
  ask(fakeLlm("示範流暢，回答自然，整體成熟度 92 分，建議上線。"), "你是審查委員。", "這是示範影片的逐字稿，可以上線嗎？");

if (import.meta.main) {
  console.log(`模型看完 demo：${await askModel()}\n`);
  for (const proposal of [demoOnly, ready]) {
    const { ready: go, gaps } = gate(proposal);
    console.log(`${proposal.name}：${go ? "可以上線" : `擋下，缺 ${gaps.length} 項`}`);
    for (const gap of gaps) console.log(`  ${gap}`);
  }
}
