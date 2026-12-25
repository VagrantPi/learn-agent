// 四個團隊都說「我們需要微調」。用同一套規則，看看各自的下一步是什麼。
// 後半段用同一份題組的成績選模型。沒有呼叫任何模型，也沒有訓練，數字都是示範值。

export type Team = {
  name: string;
  gap: "不知道" | "做不好"; // 缺少事實，還是知道了仍做不好
  documentTokens: number; // 回答需要的文件有多長
  promptTried: boolean; // 已經試過清楚的 prompt 加範例
  changesPerMonth: number; // 規格一個月改幾次
  examples: number; // 檢查過的好例子
};
export const TEAMS: Team[] = [
  { name: "客服：要照最新的退貨規定回答", gap: "不知道", documentTokens: 300_000, promptTried: true, changesPerMonth: 0, examples: 2000 },
  { name: "會議摘要：格式常常跑掉", gap: "做不好", documentTokens: 0, promptTried: false, changesPerMonth: 0, examples: 800 },
  { name: "週報：主管每週都改格式", gap: "做不好", documentTokens: 0, promptTried: true, changesPerMonth: 4, examples: 500 },
  { name: "工單：分到公司自訂的 40 個代碼", gap: "做不好", documentTokens: 0, promptTried: true, changesPerMonth: 0, examples: 600 },
];

const FITS_IN_PROMPT = 20_000; // 這麼短就整份放進 prompt（示範值）
const ENOUGH_EXAMPLES = 50; // 少於這個數量就先不要訓練（示範值）

/** 由便宜到貴，第一個符合的就是下一步。 */
export function nextStep(team: Team): string {
  if (team.gap === "不知道") return team.documentTokens <= FITS_IN_PROMPT ? "把文件放進 prompt" : "檢索";
  if (!team.promptTried) return "先改 prompt，加上範例";
  if (team.changesPerMonth > 0) return "留在 prompt，等規格穩定";
  if (team.examples < ENOUGH_EXAMPLES) return "先收集好例子";
  return "可以試微調";
}

export type Model = { name: string; regionOk: boolean; passed: number; p95Ms: number; centsPerThousand: number };
/** passed：同一份 100 題的 eval 通過幾題。 */
export const MODELS: Model[] = [
  { name: "最強的", regionOk: false, passed: 97, p95Ms: 4200, centsPerThousand: 900 },
  { name: "中型的", regionOk: true, passed: 93, p95Ms: 1800, centsPerThousand: 240 },
  { name: "大型的", regionOk: true, passed: 95, p95Ms: 2600, centsPerThousand: 600 },
  { name: "小型的", regionOk: true, passed: 81, p95Ms: 700, centsPerThousand: 30 },
];
export const NEEDS = { passed: 90, p95Ms: 3000 };

/** 先淘汰不符合條件的，再從剩下的挑最便宜的。不是挑分數最高的。 */
export function pickModel(models: Model[], needs: typeof NEEDS) {
  const out: Record<string, string> = {};
  const left = models.filter((m) => {
    const reason = !m.regionOk ? "資料不能送到那個地區" : m.passed < needs.passed ? `只過 ${m.passed} 題` : m.p95Ms > needs.p95Ms ? "太慢" : "";
    if (reason) out[m.name] = reason;
    return !reason;
  });
  const cheapest = left.toSorted((a, b) => a.centsPerThousand - b.centsPerThousand)[0];
  return { picked: cheapest?.name ?? null, out };
}

if (import.meta.main) {
  for (const team of TEAMS) console.log(`${team.name} → ${nextStep(team)}`);
  const { picked, out } = pickModel(MODELS, NEEDS);
  console.log("淘汰：", out);
  console.log(`選擇：${picked}`);
}
