import { mapLimit } from "../05-parallelization/solution.ts";
import { ask, askJson, claude, type Llm } from "../../shared/llm.ts";
import { stringField } from "../../shared/tools.ts";

export type Task = { article: string; instruction: string };
export type Articles = Record<string, string>;
const MAX_TASKS = 10;

/** Orchestrator：看過實際內容，才決定要做哪些事、分成幾件。 */
export async function plan(llm: Llm, change: string, articles: Articles): Promise<Task[]> {
  const result = await askJson(
    llm,
    "你負責規劃說明文章的修改。只列出內容和這次變更衝突的文章，每篇最多一項任務，並寫清楚要改什麼。都不用改就回傳空陣列。",
    JSON.stringify({ change, articles }),
    {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          items: {
            type: "object",
            properties: { article: { type: "string" }, instruction: { type: "string" } },
            required: ["article", "instruction"],
            additionalProperties: false,
          },
        },
      },
      required: ["tasks"],
      additionalProperties: false,
    },
  );
  const raw = (result as { tasks?: unknown }).tasks;
  if (!Array.isArray(raw)) throw new Error("計畫格式錯誤");
  const tasks = raw.map((t): Task => ({ article: stringField(t, "article"), instruction: stringField(t, "instruction") }));

  // 計畫是模型寫的，執行前先檢查
  const unknown = tasks.filter((t) => !Object.hasOwn(articles, t.article)).map((t) => t.article);
  if (unknown.length) throw new Error(`計畫提到不存在的文章：${unknown.join("、")}`);
  if (new Set(tasks.map((t) => t.article)).size !== tasks.length) throw new Error("同一篇文章被分派兩次");
  if (tasks.length > MAX_TASKS) throw new Error(`任務過多：${tasks.length}`);
  return tasks;
}

/** Worker：只看得到自己的那一篇，和自己的指示。 */
export function rewrite(llm: Llm, task: Task, original: string): Promise<string> {
  return ask(llm, "依指示修改文章，其他內容保持原樣。只輸出修改後的全文。", `指示：${task.instruction}\n\n文章：\n${original}`);
}

export async function updateArticles(llm: Llm, change: string, articles: Articles) {
  const tasks = await plan(llm, change, articles);
  if (tasks.length === 0) return { drafts: {}, summary: "沒有需要修改的文章。" };

  const texts = await mapLimit(tasks, 3, (task) => rewrite(llm, task, articles[task.article]!));
  const drafts: Articles = Object.fromEntries(tasks.map((task, i) => [task.article, texts[i]!]));

  // 彙整：把所有結果合成一份給人審核的摘要
  const summary = await ask(llm, "用三句話以內，向審核者說明改了哪些文章，以及各篇說法是否一致。", JSON.stringify({ change, drafts }));
  return { drafts, summary };
}

if (import.meta.main) {
  console.log(await updateArticles(claude, "退貨期限從 7 天延長為 14 天", {
    退貨說明: "到貨 7 天內可申請退貨，商品需保持完整。",
    運費說明: "滿 1000 元免運。退貨運費由買家負擔。",
    會員常見問題: "Q：買錯了怎麼辦？A：請在一週內申請退貨。",
  }));
}
