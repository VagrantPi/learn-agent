import type Anthropic from "@anthropic-ai/sdk";
import type { Llm, Reply } from "./llm.ts";
import { approxTokens } from "./tokens.ts";

// 規則模型：不照劇本，而是真的去讀工具規格與回傳內容，再用固定規則決定下一步。
// 所以改了工具，結果才會跟著變。它比真的模型笨得多，只能驗證評估流程，不能預測 Claude 的表現。

/** 切成可以比對的詞：英數字取整個單字，中文取相鄰兩字。 */
function terms(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const pairs = (text.match(/[一-鿿]+/g) ?? []).flatMap((run) => Array.from({ length: run.length - 1 }, (_, i) => run.slice(i, i + 2)));
  return new Set([...words, ...pairs]);
}

function overlap(a: string, b: string): number {
  const other = terms(b);
  return [...terms(a)].filter((t) => other.has(t)).length;
}

/** 說明裡叫你「請改用」別的工具，那一句就不是這個工具的用途。 */
const purpose = (spec: Anthropic.Tool) =>
  [spec.name, ...(spec.description ?? "").split("。").filter((s) => !s.includes("請改用"))].join(" ");

/** 依重疊的詞數排序。tied 代表第一名不只一個，也就是分不出該用哪個。 */
export function rankTools(specs: Anthropic.Tool[], request: string) {
  const ranked = specs
    .map((spec) => ({ spec, score: overlap(request, purpose(spec)) }))
    .sort((a, b) => b.score - a.score); // 同分時維持原本的順序
  return { ranked, tied: ranked.length > 1 && ranked[0]!.score === ranked[1]!.score };
}

/** 選出最符合的工具。分不出來就回傳 undefined，不讓運氣好的猜測算成答對。 */
export function pickTool(specs: Anthropic.Tool[], request: string): string | undefined {
  const { ranked, tied } = rankTools(specs, request);
  return tied || !ranked[0]?.score ? undefined : ranked[0].spec.name;
}

type Call = { name: string; input: Record<string, string> };
type Result = { text: string; isError: boolean };
type Fact = { key: string; value: string };

/** 從回傳內容取出一筆筆資料。看得懂 JSON，也看得懂「key：value｜key：value」。 */
function records(text: string): Fact[][] {
  try {
    const data: unknown = JSON.parse(text);
    return (Array.isArray(data) ? data : [data]).map((row) => Object.entries(row as object).map(([key, value]) => ({ key, value: String(value) })));
  } catch {
    return text.split("\n").map((line) => [...line.matchAll(/([^：｜\s]+)：([^｜\s]+)/g)].map((m) => ({ key: m[1]!, value: m[2]! })));
  }
}

/** 替參數找可能的值，最有把握的排前面。名稱越模糊，候選就越多。 */
function candidates(param: string, task: string, action: string, seen: string[]): string[] {
  const quoted = action.match(/「(.+?)」/)?.[1];
  const email = task.match(/[\w.]+@[\w.]+\w/)?.[0];
  if (/^(note|text)$/.test(param)) return quoted ? [quoted] : [];
  if (/^(q|query|topic)$/.test(param)) return [action];
  if (/email|^user$/.test(param)) return email ? [email] : [];
  // 其餘都當成 ID：先挑和任務最像的那一筆資料，再找同名的欄位，找不到才用長得像的
  const best = seen.flatMap(records).filter((r) => r.length > 0)
    .map((row) => ({ row, score: overlap(task, row.map((f) => f.value).join(" ")) }))
    .sort((a, b) => b.score - a.score)[0]?.row ?? [];
  const exact = best.filter((f) => f.key === param);
  const similar = exact.length ? exact : [...best.filter((f) => f.key === "id"), ...best.filter((f) => /_(id|no)$/.test(f.key))];
  return [...new Set(similar.map((f) => f.value))];
}

function* solve(task: string, specs: Anthropic.Tool[]): Generator<Call, string, Result> {
  // 任務寫成「背景。請做甲，然後做乙。」
  const actions = (task.split("請").at(-1) ?? "").replace(/。$/, "").split("，然後");
  const seen: string[] = [];
  const answers: string[] = [];

  function* use(spec: Anthropic.Tool, action: string, depth = 0): Generator<Call, Result | undefined, Result> {
    const schema = spec.input_schema as { properties?: Record<string, { description?: string }>; required?: string[] };
    let options: Record<string, string>[] = [{}];
    for (const param of schema.required ?? []) {
      let values = candidates(param, task, action, seen);
      // 缺少這個值，但說明寫了可以從哪個工具取得，就先去呼叫那個工具
      const source = specs.find((s) => s.name !== spec.name && schema.properties?.[param]?.description?.includes(s.name));
      if (values.length === 0 && source && depth < 2) {
        yield* use(source, action, depth + 1);
        values = candidates(param, task, action, seen);
      }
      options = options.flatMap((o) => values.map((v) => ({ ...o, [param]: v })));
    }
    let result: Result | undefined;
    for (const input of options) {
      result = yield { name: spec.name, input };
      if (!result.isError) {
        seen.push(result.text);
        return result;
      }
    }
    return result;
  }

  for (const action of actions) {
    const { ranked, tied } = rankTools(specs, action);
    // 分得出來就用第一名；分不出來就把同分的一個個試，直到結果看起來和要做的事有關
    for (const { spec } of tied ? ranked.filter((r) => r.score === ranked[0]!.score) : ranked.slice(0, 1)) {
      const result = yield* use(spec, action);
      if (!result || result.isError) continue;
      answers.push(result.text);
      if (!tied || overlap(action, result.text) > 0) break;
    }
  }
  return answers.join("\n") || "無法完成，請轉交專人。";
}

/** 每個任務建立一個新的，因為它會記住做到哪裡。usage 是近似值。 */
export function ruleModel(): Llm {
  let run: Generator<Call, string, Result> | undefined;
  let step = 0;
  return async (request) => {
    const last = request.messages.at(-1)!.content;
    let next: IteratorResult<Call, string>;
    if (run) {
      const block = (last as Anthropic.ToolResultBlockParam[])[0]!;
      next = run.next({ text: String(block.content), isError: block.is_error ?? false });
    } else {
      run = solve(String(last), (request.tools ?? []) as Anthropic.Tool[]);
      next = run.next();
    }
    const content = next.done
      ? [{ type: "text", text: next.value, citations: null }]
      : [{ type: "tool_use", id: `call_${++step}`, name: next.value.name, input: next.value.input }];
    return {
      stop_reason: next.done ? "end_turn" : "tool_use",
      content,
      usage: { input_tokens: approxTokens(JSON.stringify(request)), output_tokens: approxTokens(JSON.stringify(content)) },
    } as Reply;
  };
}
