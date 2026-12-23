import { ask, claude, type Llm } from "../../shared/llm.ts";

const OUTLINE = "依提供的事實，列出出貨延遲公告的大綱。每行一點，以「- 」開頭，共 3 到 5 點。必須涵蓋：原因、新到貨日、補償。只輸出大綱。";
const WRITE = "依大綱寫成給客人的公告，150 字以內，語氣誠懇。不要加入大綱沒有的承諾。只輸出公告。";
const TRANSLATE = "把公告翻成英文。所有數字保留阿拉伯數字，日期維持原格式。只輸出譯文。";

/** Gate：純程式檢查，回傳所有問題；空陣列代表通過。 */
export function outlineProblems(outline: string): string[] {
  const points = outline.split("\n").filter((line) => line.startsWith("- "));
  const problems = ["原因", "到貨", "補償"].filter((word) => !outline.includes(word)).map((word) => `缺少「${word}」`);
  if (points.length < 3 || points.length > 5) problems.push(`需要 3 到 5 點，目前 ${points.length} 點`);
  return problems;
}

export async function makeOutline(llm: Llm, facts: string, maxAttempts = 2): Promise<string> {
  let input = facts;
  let problems: string[] = [];
  for (let i = 0; i < maxAttempts; i++) {
    const outline = await ask(llm, OUTLINE, input);
    problems = outlineProblems(outline);
    if (problems.length === 0) return outline;
    input = `${facts}\n\n上一版大綱：\n${outline}\n\n請修正：${problems.join("；")}`;
  }
  throw new Error(`大綱未通過檢查：${problems.join("；")}`);
}

export async function delayNotice(llm: Llm, facts: string) {
  const outline = await makeOutline(llm, facts);  // 步驟 1，附 gate
  const zh = await ask(llm, WRITE, outline);      // 步驟 2，只看得到大綱
  const en = await ask(llm, TRANSLATE, zh);       // 步驟 3，只看得到公告
  return { zh, en };
}

if (import.meta.main) {
  const facts = "原因：颱風導致倉庫停工。原到貨日 2026-12-22，新到貨日 2026-12-25。補償：100 元折價券。";
  console.log(await delayNotice(claude, facts));
}
