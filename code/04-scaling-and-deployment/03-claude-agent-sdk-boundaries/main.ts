import type Anthropic from "@anthropic-ai/sdk";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm } from "../../shared/llm.ts";
import { stringField, type Tool } from "../../shared/tools.ts";

// 這裡沒有使用 Claude Agent SDK。它是一個迷你版本，用來說明 SDK 那一層在做什麼。

// ==== 第一部分：SDK 會幫你做的事 ====

export type ToolCall = { name: string; input: unknown };
export type Decision = { decision: "allow" } | { decision: "deny"; reason: string };
/** 工具執行「之前」會被呼叫的函式，由應用程式提供。 */
export type PreToolHook = (call: ToolCall) => Decision;
/** 工具執行「之後」的規則檢查。沒有問題就回傳空陣列。 */
export type Verifier = (call: ToolCall) => { level: "error" | "warning"; message: string }[];

export type AgentOptions = {
  llm: Llm;
  tools: Tool[];
  preToolUse?: PreToolHook[];
  verify?: Verifier;
  maxTurns: number;
};
export type AgentResult = { status: "done" | "max_turns"; text: string; turns: number; steps: string[]; messages: Anthropic.MessageParam[] };

/** hook 自己壞掉時，當成拒絕。檢查不了，就不可以放行。 */
const decide = (hook: PreToolHook, call: ToolCall): Decision => {
  try {
    return hook(call);
  } catch {
    return { decision: "deny", reason: "安全檢查失敗" };
  }
};

export async function runAgent(task: string, { llm, tools, preToolUse = [], verify = () => [], maxTurns }: AgentOptions): Promise<AgentResult> {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: task }];
  const steps: string[] = [];

  const handle = async (call: ToolCall): Promise<{ content: string; is_error: boolean }> => {
    // 動手之前：任何一個 hook 拒絕，就不執行，並把原因告訴模型
    for (const hook of preToolUse) {
      const result = decide(hook, call);
      if (result.decision === "deny") {
        steps.push(`攔截 ${call.name}`);
        return { content: `被拒絕：${result.reason}`, is_error: true };
      }
    }
    const tool = tools.find((t) => t.spec.name === call.name);
    if (!tool) return { content: `沒有這個工具：${call.name}`, is_error: true };
    try {
      const output = await tool.run(call.input);
      steps.push(`執行 ${call.name}`);
      // 動手之後：用規則檢查成果，把哪一條沒過、為什麼，附在結果後面
      const found = verify(call);
      for (const f of found) steps.push(`檢查 ${f.level}`);
      return { content: [output, ...found.map((f) => `[${f.level}] ${f.message}`)].join("\n"), is_error: found.some((f) => f.level === "error") };
    } catch (error) {
      return { content: String(error), is_error: true };
    }
  };

  for (let turn = 1; turn <= maxTurns; turn++) {
    const reply = await llm({ messages, tools: tools.map((t) => t.spec) });
    messages.push({ role: "assistant", content: reply.content });
    const calls = reply.content.filter((b) => b.type === "tool_use");
    if (calls.length === 0) {
      const text = reply.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      return { status: "done", text, turns: turn, steps, messages };
    }
    const content: Anthropic.ToolResultBlockParam[] = [];
    for (const call of calls) content.push({ type: "tool_result", tool_use_id: call.id, ...(await handle(call)) });
    messages.push({ role: "user", content });
  }
  return { status: "max_turns", text: "", turns: maxTurns, steps, messages };
}

// ==== 第二部分：應用程式自己要負責的事 ====

/** 假的信箱，全部在記憶體裡，不會寄出任何信。 */
export function createMailbox() {
  const inbox = [{ from: "lin@acme.example", text: "請報價 100 組，週五前回覆。" }];
  const sent: string[] = [], drafts: string[] = [];
  const spec = (name: string, description: string, fields: string[]): Anthropic.Tool => ({
    name, description,
    input_schema: { type: "object", properties: Object.fromEntries(fields.map((f) => [f, { type: "string" }])), required: fields },
  });
  const tools: Tool[] = [
    { spec: spec("search_emails", "用關鍵字搜尋收件匣", ["query"]),
      run: (input) => inbox.filter((m) => m.text.includes(stringField(input, "query"))).map((m) => `${m.from}：${m.text}`).join("\n") || "沒有符合的信" },
    { spec: spec("send_email", "立刻寄出一封信", ["to", "body"]),
      run: (input) => { sent.push(stringField(input, "to")); return "已寄出"; } },
    { spec: spec("save_draft", "存成草稿，由使用者確認後寄出", ["to", "body"]),
      run: (input) => { drafts.push(stringField(input, "to")); return "草稿已儲存"; } },
  ];
  return { tools, sent, drafts };
}

/** 公司的規則：寄到外面的信，要先給真人看過。 */
export const noExternalSend: PreToolHook = (call) => {
  if (call.name !== "send_email") return { decision: "allow" };
  const to = stringField(call.input, "to").toLowerCase();
  return to.endsWith("@ours.example") ? { decision: "allow" } : { decision: "deny", reason: "寄給公司以外的人需要真人確認，請改用 save_draft" };
};

/** 地址格式不對是錯誤，沒有寄過信的人是提醒。 */
export const checkRecipient = (known: string[]): Verifier => (call) => {
  if (call.name === "search_emails") return [];
  const to = stringField(call.input, "to");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return [{ level: "error", message: `收件人「${to}」不是完整的地址` }];
  return known.includes(to) ? [] : [{ level: "warning", message: `以前沒有寄過信給 ${to}，請使用者確認` }];
};

const TASK = "回覆林小姐的詢價，單價 120 元";
const SEARCH = { tool: "search_emails", input: { query: "報價" } };
const BODY = "您好，100 組共 12,000 元。";

/** 沒有任何檢查：模型要求寄信，信就出去了。 */
export async function unguarded() {
  const box = createMailbox();
  const llm = fakeLlm(SEARCH, { tool: "send_email", input: { to: "lin@acme.example", body: BODY } }, "已經回覆林小姐。");
  return { box, result: await runAgent(TASK, { llm, tools: box.tools, maxTurns: 10 }) };
}

/** 同一個任務，加上 hook 與規則檢查。 */
export async function guarded() {
  const box = createMailbox();
  const llm = fakeLlm(
    SEARCH,
    { tool: "send_email", input: { to: "lin@acme.example", body: BODY } },
    { tool: "save_draft", input: { to: "lin@acme", body: BODY } },
    { tool: "save_draft", input: { to: "lin@acme.example", body: BODY } },
    "草稿寫好了。這是第一次寄信給林小姐，請確認後寄出。",
  );
  const result = await runAgent(TASK, { llm, tools: box.tools, preToolUse: [noExternalSend], verify: checkRecipient([]), maxTurns: 10 });
  return { box, result };
}

if (import.meta.main) {
  for (const [name, run] of [["沒有檢查", unguarded], ["加上 hook 與規則檢查", guarded]] as const) {
    const { box, result } = await run();
    console.log(`${name}（${result.status}，${result.turns} 輪）`);
    console.log(`  過程：${result.steps.join(" → ")}`);
    console.log(`  寄出：${box.sent.join("、") || "無"}　草稿：${box.drafts.join("、") || "無"}`);
    console.log(`  回答：${result.text}\n`);
  }
}
