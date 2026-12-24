import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";

// ---- 最底層：transcript，只能新增 ----

/** external 是外部內容，例如客人的來信或網頁。M2-07 會用它決定可不可信。 */
export type Role = "user" | "assistant" | "tool" | "external";
export type Entry = { id: string; session: string; role: Role; text: string };

/** 沒有修改與刪除的方法。編號由程式產生，例如 s1#3 是 s1 的第 3 筆。 */
export class TranscriptLog {
  private entries: Entry[] = [];

  append(session: string, role: Role, text: string): string {
    const id = `${session}#${this.entries.filter((e) => e.session === session).length + 1}`;
    this.entries.push(Object.freeze({ id, session, role, text }));
    return id;
  }
  get(id: string): Entry | undefined {
    return this.entries.find((e) => e.id === id);
  }
  list(session?: string): Entry[] {
    return this.entries.filter((e) => session === undefined || e.session === session);
  }
  /** 關鍵字比對，不是語意搜尋。 */
  search(keyword: string, limit = 5): Entry[] {
    return this.entries.filter((e) => e.text.includes(keyword)).slice(0, limit);
  }
}

// ---- 上面一層：筆記，每一條都指回 transcript ----

export type Note = { id: string; text: string; source: string };
export const showEntry = (e: Entry) => `[${e.id}] ${e.role}：${e.text}`;

export function noteWrite(log: TranscriptLog, notes: Note[]): AgentTool {
  return {
    spec: {
      name: "note_write",
      description: "記下一件以後的 session 會需要的事。查得到的現況不用記。source 填它的依據，例如 s1#3。",
      input_schema: { type: "object", properties: { text: { type: "string" }, source: { type: "string" } }, required: ["text", "source"] },
    },
    run: (input) => {
      const source = stringField(input, "source");
      if (!log.get(source)) throw new Error(`沒有 ${source} 這筆紀錄`);
      const note = { id: `n${notes.length + 1}`, text: stringField(input, "text"), source };
      notes.push(note);
      return `已記下 ${note.id}`;
    },
  };
}

export function memorySearch(log: TranscriptLog, notes: Note[]): AgentTool {
  return {
    spec: {
      name: "memory_search",
      description: "用一個關鍵字搜尋筆記與過去的對話原文。system 裡的記憶不夠用時使用。",
      input_schema: { type: "object", properties: { keyword: { type: "string" } }, required: ["keyword"] },
    },
    run: (input) => {
      const keyword = stringField(input, "keyword");
      const found = [...notes.filter((n) => n.text.includes(keyword)).map((n) => `[${n.id}] 筆記：${n.text}（${n.source}）`), ...log.search(keyword).map(showEntry)];
      return found.join("\n") || `找不到「${keyword}」，換一個關鍵字`;
    },
  };
}

// ---- 最上層：每個 session 一開始就放進 system 的內容 ----

/** 依序放入筆記，直到預算用完。沒放進去的要說出來，模型才知道還有東西可以查。 */
export function injected(notes: Note[], maxTokens: number): string {
  const lines: string[] = [];
  for (const n of notes) {
    const line = `- ${n.text}（${n.source}）`;
    if (approxTokens([...lines, line].join("\n")) > maxTokens) break;
    lines.push(line);
  }
  const rest = notes.length - lines.length;
  if (rest > 0) lines.push(`（另有 ${rest} 條，用 memory_search 查詢）`);
  return lines.join("\n");
}

export const SYSTEM = "你是報表助理。回答要用元，並說明計算方式。";
export const withMemory = (memory: string) => (memory ? `${SYSTEM}\n\n<memory>\n${memory}\n</memory>` : SYSTEM);

// ---- 示範 ----

/** 示範用的訂單系統。真正的規則沒有寫在工具裡：金額單位是分，而且包含退款。 */
export const orderTotal: AgentTool = {
  spec: {
    name: "order_total",
    description: "查詢某個月的訂單總額。",
    input_schema: { type: "object", properties: { month: { type: "string" }, status: { type: "string", enum: ["all", "refunded"] } }, required: ["month", "status"] },
  },
  run: (input) => (stringField(input, "status") === "all" ? "1200000" : "300000"),
};

/** 第一個 session 的紀錄：兩個錯誤、一次糾正，還有很多之後用不到的內容。 */
export function firstSession(): TranscriptLog {
  const log = new TranscriptLog();
  log.append("s1", "user", "11 月營收多少？");
  log.append("s1", "tool", "order_total → 900000");
  log.append("s1", "assistant", "11 月營收是 900,000 元。");
  log.append("s1", "user", "不對。資料庫的金額單位是分，不是元。");
  log.append("s1", "user", "營收也要扣掉退款，財務部的定義是這樣。");
  log.append("s1", "user", "11 月 30 日的資料晚到，那天的數字是 12/2 才補上的。");
  for (let i = 1; i <= 60; i++) log.append("s1", "tool", `訂單 ${2000 + i}：已付款，金額 ${15000 + i * 10}，出貨倉庫 A`);
  return log;
}

const total = (status: string) => ({ tool: "order_total", input: { month: "2026-12", status } });
const approve = async () => true;
const QUESTION = "12 月營收多少？";

/** Session 結束前，請 agent 挑出值得留下的事。 */
export async function wrapUp(llm: Llm, log: TranscriptLog, notes: Note[]) {
  const task = `這個 session 要結束了。挑出以後會需要的事，用 note_write 記下來。\n${log.list().map(showEntry).join("\n")}`;
  return runAgent(llm, { system: SYSTEM, tools: [noteWrite(log, notes)], approve }, task);
}

/** 同一個問題，三種記憶。s2 是全新的 session，messages 裡只有這個問題。 */
export async function compare() {
  const log = firstSession();
  const notes: Note[] = [];
  const writer = fakeLlm(
    { tool: "note_write", input: { text: "資料庫的金額單位是分，換算成元要除以 100", source: "s1#4" } },
    { tool: "note_write", input: { text: "營收要扣掉退款（財務部的定義）", source: "s1#5" } },
    "已記下兩條規則。",
  );
  await wrapUp(writer, log, notes);

  const right = [total("all"), total("refunded"), "12 月營收是 9,000 元（總額 12,000 元，扣掉退款 3,000 元）。"];
  const runs = {
    沒有記憶: { memory: "", script: [total("all"), "12 月營收是 1,200,000 元。"] },
    整包歷史: { memory: log.list().map(showEntry).join("\n"), script: right },
    分層記憶: { memory: injected(notes, 200), script: right },
  };
  const results: Record<string, { answer: string; firstRequest: number; total: number }> = {};
  for (const [name, { memory, script }] of Object.entries(runs)) {
    const llm = fakeLlm(...script);
    const { text } = await runAgent(llm, { system: withMemory(memory), tools: [orderTotal, memorySearch(log, notes)], approve }, QUESTION);
    const sizes = llm.requests.map((r) => approxTokens(JSON.stringify(r)));
    results[name] = { answer: text, firstRequest: sizes[0]!, total: sizes.reduce((a, b) => a + b, 0) };
  }
  return { log, notes, results };
}

/** 筆記沒記的細節，回到最底層找。 */
export async function lookup(log: TranscriptLog, notes: Note[]) {
  const llm = fakeLlm({ tool: "memory_search", input: { keyword: "11 月 30 日" } }, "那天的資料晚到，12/2 才補上（s1#6），所以月初看到的數字比較低。");
  const result = await runAgent(llm, { system: withMemory(injected(notes, 200)), tools: [memorySearch(log, notes)], approve }, "為什麼 11 月的報表後來變了？");
  return { ...result, llm };
}

if (import.meta.main) {
  const { log, notes, results } = await compare();
  console.log(`== s1 有 ${log.list().length} 筆紀錄，留下 ${notes.length} 條筆記\n${injected(notes, 200)}`);
  console.log(`\n== 預算只有 30 時\n${injected(notes, 30)}`);
  for (const [name, r] of Object.entries(results)) console.log(`\n== ${name}\n${r.answer}\n第一次請求約 ${r.firstRequest} tokens，合計約 ${r.total}（估算）`);
  const { text, llm } = await lookup(log, notes);
  console.log(`\n== 查細節\n${JSON.stringify(llm.requests[1], null, 2)}\n${text}`);
}
