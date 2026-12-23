import { ask, askJson, claude, type Llm } from "../../shared/llm.ts";

const CRITERIA = `1. 先承認客人的不便，再談處理方式
2. 說清楚下一步是什麼、何時完成
3. 不承諾事實中沒有提到的補償
4. 不把責任推給客人或物流`;

/** Generator：第一次直接寫，之後依意見修改。 */
export function generate(llm: Llm, task: string, previous?: { draft: string; problems: string[] }): Promise<string> {
  const input = previous
    ? `${task}\n\n上一版：\n${previous.draft}\n\n請修正以下問題，其他部分保持原樣：\n${previous.problems.map((p) => `- ${p}`).join("\n")}`
    : task;
  return ask(llm, "依照事實，寫一封回覆客訴的信，200 字以內。只輸出信件內容。", input);
}

/** Evaluator：只負責挑問題，不負責改寫。回傳空陣列代表通過。 */
export async function evaluate(llm: Llm, task: string, draft: string): Promise<string[]> {
  const result = await askJson(
    llm,
    `你是客服品質審核員。逐條檢查 <draft> 是否符合標準，只列出不符合的項目。每項寫出違反哪一條、哪一句有問題、該怎麼改。全部符合就回傳空陣列。\n\n${CRITERIA}`,
    `<task>\n${task}\n</task>\n<draft>\n${draft}\n</draft>`,
    {
      type: "object",
      properties: { problems: { type: "array", items: { type: "string" } } },
      required: ["problems"],
      additionalProperties: false,
    },
  );
  const problems = (result as { problems?: unknown }).problems;
  if (!Array.isArray(problems) || !problems.every((p) => typeof p === "string")) throw new Error("評估結果格式錯誤");
  return problems;
}

export async function refine(llm: Llm, task: string, maxRounds = 3) {
  let current: { draft: string; problems: string[] } | undefined;
  let best: { draft: string; problems: string[] } | undefined;
  for (let round = 1; round <= maxRounds; round++) {
    const draft = await generate(llm, task, current);
    current = { draft, problems: await evaluate(llm, task, draft) };
    if (!best || current.problems.length < best.problems.length) best = current; // 最後一版不一定最好
    if (current.problems.length === 0) return { ...current, passed: true, rounds: round };
  }
  if (!best) throw new Error("maxRounds 至少要是 1");
  return { ...best, passed: false, rounds: maxRounds }; // 沒通過就交給真人，並附上剩下的問題
}

if (import.meta.main) {
  console.log(await refine(claude, "客人抱怨訂單 1042 晚了 6 天還沒到。事實：颱風導致倉庫停工，新到貨日 2026-12-25，可全額退款。"));
}
