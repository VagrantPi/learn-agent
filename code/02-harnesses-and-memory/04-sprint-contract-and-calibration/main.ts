import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

// ---- 一、Sprint contract：動手之前，先談好怎樣算完成 ----

/** 一條驗收標準：做什麼操作，應該看到什麼。covers 是它在檢查哪個交付項目。 */
export type Criterion = { id: string; covers: string; action: string; expected: string };
export type Contract = { sprint: string; deliverables: string[]; criteria: Criterion[] };

export const PROPOSE = "你是工程師。依 sprint 目標提出契約：這次交付什麼，以及怎麼驗證。只談結果，還不要寫程式。收到意見就修改契約。";
export const OBJECT = "你是驗收人員。檢查這份契約：有沒有漏掉目標的一部分？每一條標準，你能不能實際操作並判斷對錯？只列出問題，沒有問題就回傳空陣列。";

const strings = (...names: string[]) => Object.fromEntries(names.map((n) => [n, { type: "string" }]));
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const CONTRACT_SCHEMA = object({
  ...strings("sprint"),
  deliverables: { type: "array", items: { type: "string" } },
  criteria: { type: "array", items: object(strings("id", "covers", "action", "expected")) },
});
const OBJECTION_SCHEMA = object({ objections: { type: "array", items: { type: "string" } } });

/** 雙方輪流，直到沒有意見。談不攏就停下來，不能在沒有共識時開工。 */
export async function negotiate(generator: Llm, evaluator: Llm, goal: string, maxRounds = 3) {
  let input = `目標：${goal}`;
  for (let round = 1; round <= maxRounds; round++) {
    const contract = (await askJson(generator, PROPOSE, input, CONTRACT_SCHEMA)) as Contract;
    const draft = JSON.stringify(contract, null, 2);
    const { objections } = (await askJson(evaluator, OBJECT, `目標：${goal}\n<contract>\n${draft}\n</contract>`, OBJECTION_SCHEMA)) as { objections?: unknown };
    if (!Array.isArray(objections)) throw new Error("審查結果格式錯誤");
    if (objections.length === 0) return { contract, rounds: round };
    input = `目標：${goal}\n上一版：\n${draft}\n請處理以下意見：\n${objections.map((o) => `- ${o}`).join("\n")}`;
  }
  throw new Error(`談了 ${maxRounds} 輪仍沒有共識，請真人決定`);
}

// ---- 二、評分：每一項都有硬性門檻，不看平均 ----

/** 四個面向沿用原文，分數與門檻是這裡的示範值（1 到 5 分）。 */
export const THRESHOLDS = { 產品深度: 3, 功能: 4, 視覺設計: 3, 程式品質: 3 };
export type Scores = Record<keyof typeof THRESHOLDS, number>;

export function grade(scores: Scores) {
  const names = Object.keys(THRESHOLDS) as (keyof Scores)[];
  const failed = names.filter((n) => !(scores[n] >= THRESHOLDS[n])); // 寫成「不是大於等於」，缺少分數或 NaN 也算不及格
  return { passed: failed.length === 0, failed, average: names.reduce((sum, n) => sum + scores[n], 0) / names.length };
}

// ---- 三、校準：拿真人已經判斷過的成果，檢查 evaluator 可不可信 ----

/** 一份成果裡，evaluator 觀察得到的事。 */
export type Output = { hasButton: boolean; clickWorks: boolean; emptyRangeHandled: boolean; animated: boolean };
export type Sample = { id: string; output: Output; human: "pass" | "fail" };
export type Evaluate = (output: Output) => "pass" | "fail";

const sample = (id: string, human: "pass" | "fail", hasButton: boolean, clickWorks: boolean, emptyRangeHandled: boolean, animated: boolean): Sample =>
  ({ id, human, output: { hasButton, clickWorks, emptyRangeHandled, animated } });

/** 調整 evaluator 時看的樣本。 */
export const TUNING: Sample[] = [
  sample("完整又有動畫", "pass", true, true, true, true),
  sample("完整但樸素", "pass", true, true, true, false),
  sample("完整，另一種版面", "pass", true, true, true, false),
  sample("只有按鈕，按了沒反應", "fail", true, false, false, true),
  sample("正常日期可用，空的日期範圍會當掉", "fail", true, true, false, true),
  sample("連按鈕都沒有", "fail", false, false, false, false),
];
/** 調整時不看，最後才用來確認的樣本。 */
export const HELD_OUT: Sample[] = [
  sample("新的好成果", "pass", true, true, true, false),
  sample("新的壞成果，沒有接上功能", "fail", true, false, true, false),
  sample("新的壞成果，沒處理空範圍", "fail", true, true, false, false),
];

const verdict = (ok: boolean) => (ok ? "pass" : "fail");
/** 三個版本的 evaluator。用規則代替模型，結果固定，才看得出校準在量什麼。 */
export const EVALUATORS: Record<string, Evaluate> = {
  "過寬：看起來有就好": (o) => verdict(o.hasButton),
  "過嚴：還要有動畫": (o) => verdict(o.clickWorks && o.emptyRangeHandled && o.animated),
  "校準後：操作，並測邊界": (o) => verdict(o.clickWorks && o.emptyRangeHandled),
};

export function compare(samples: Sample[], evaluate: Evaluate) {
  const wrong = samples.map((s) => ({ ...s, said: evaluate(s.output) })).filter((s) => s.said !== s.human);
  return {
    falseAccepts: wrong.filter((s) => s.said === "pass").map((s) => s.id), // 壞的被放行
    falseRejects: wrong.filter((s) => s.said === "fail").map((s) => s.id), // 好的被擋下
    agreement: `${samples.length - wrong.length} / ${samples.length}`,
  };
}

// ---- 示範 ----

const GOAL = "使用者可以下載匯出的訂單檔案";
const contract = (criteria: Criterion[]): Contract => ({ sprint: "download", deliverables: ["下載按鈕", "空資料的提示"], criteria });
export const VAGUE = contract([{ id: "c1", covers: "下載按鈕", action: "使用下載功能", expected: "運作正常" }]);
export const AGREED = contract([
  { id: "c1", covers: "下載按鈕", action: "選 12/1 到 12/7，按「下載」", expected: "取得 orders.csv，共 5 列" },
  { id: "c2", covers: "空資料的提示", action: "選沒有訂單的日期，按「下載」", expected: "畫面顯示「這段期間沒有訂單」，不產生檔案" },
]);

export async function demoNegotiation() {
  const generator = fakeLlm(JSON.stringify(VAGUE), JSON.stringify(AGREED));
  const evaluator = fakeLlm(
    JSON.stringify({ objections: ["c1 的「運作正常」無法判斷，請寫出操作與看得到的結果", "「空資料的提示」沒有任何標準"] }),
    JSON.stringify({ objections: [] }),
  );
  return { ...(await negotiate(generator, evaluator, GOAL)), generator, evaluator };
}

if (import.meta.main) {
  const { contract: agreed, rounds, generator } = await demoNegotiation();
  console.log(`== 契約談了 ${rounds} 輪\n${JSON.stringify(agreed, null, 2)}\n\n第 2 輪送給 generator：\n${generator.requests[1]!.messages[0]!.content}`);
  const scores: Scores = { 產品深度: 5, 功能: 2, 視覺設計: 5, 程式品質: 4 };
  console.log("\n== 評分", scores, grade(scores));
  for (const [name, evaluate] of Object.entries(EVALUATORS)) console.log(`\n== ${name}\n調整用：`, compare(TUNING, evaluate), "\n保留的：", compare(HELD_OUT, evaluate));
}
