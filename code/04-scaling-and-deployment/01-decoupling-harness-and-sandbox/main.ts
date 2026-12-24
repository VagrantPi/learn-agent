import type Anthropic from "@anthropic-ai/sdk";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm, Reply } from "../../shared/llm.ts";

// ---- session：發生過的每件事，只能新增。放在 harness 和 sandbox 的外面 ----

export type Event =
  | { type: "user"; text: string }
  | { type: "model"; content: Reply["content"] }
  | { type: "tool_result"; callId: string; text: string; isError: boolean };

export function createSessionStore() {
  const sessions = new Map<string, Event[]>();
  const find = (id: string) => {
    const events = sessions.get(id);
    if (!events) throw new Error(`沒有這個 session：${id}`);
    return events;
  };
  return {
    create: (id: string) => void sessions.set(id, []),
    emitEvent: (id: string, event: Event) => void find(id).push(structuredClone(event)),
    getSession: (id: string): Event[] => structuredClone(find(id)),
  };
}
export type SessionStore = ReturnType<typeof createSessionStore>;

// ---- 雙手：sandbox 用同一份配方建立，壞了就換一個 ----

export type Sandbox = { id: string; execute(name: string, input: unknown): string };
export class SandboxDown extends Error {}

export type Resources = { files: Record<string, string> };

/** 虛擬的 sandbox：只有一個工具，用一般函式模擬。diesAt 是第幾次執行時掛掉。 */
export function provision(id: string, { files }: Resources, diesAt = Infinity): Sandbox {
  let runs = 0;
  return {
    id,
    execute(name, input) {
      if (++runs >= diesAt) throw new SandboxDown(`${id} 沒有回應`);
      const text = files[(input as { path: string }).path];
      if (name !== "sum_amounts" || text === undefined) throw new Error(`無法執行 ${name}`);
      return String(text.split("\n").slice(1).reduce((sum, line) => sum + Number(line.split(",")[1]), 0));
    },
  };
}

/** 第一次用到才建立。掛掉就丟掉，下次再用時換一個新的。 */
export function createHands(create: (n: number) => Sandbox) {
  let current: Sandbox | null = null;
  const created: string[] = [];
  return {
    created,
    execute(name: string, input: unknown): string {
      if (!current) {
        current = create(created.length + 1);
        created.push(current.id);
      }
      try {
        return current.execute(name, input);
      } catch (error) {
        if (error instanceof SandboxDown) current = null;
        throw error;
      }
    },
  };
}
export type Hands = Pick<ReturnType<typeof createHands>, "execute">;

// ---- 大腦：harness 自己不記得任何事，每一步都從 session 讀 ----

export const SUM_TOOL: Anthropic.Tool = {
  name: "sum_amounts",
  description: "加總 CSV 檔案裡的金額。如果執行環境中斷，可以再呼叫一次，會換一個新的環境。",
  input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
};

export function toMessages(events: Event[]): Anthropic.MessageParam[] {
  return events.map((e) => {
    if (e.type === "user") return { role: "user", content: e.text };
    if (e.type === "model") return { role: "assistant", content: e.content };
    return { role: "user", content: [{ type: "tool_result", tool_use_id: e.callId, content: e.text, is_error: e.isError }] };
  });
}

/** 推進一步：看最後一筆事件，決定要執行工具，還是呼叫模型。回傳 false 代表已經做完。 */
export async function step(store: SessionStore, sessionId: string, llm: Llm, hands: Hands): Promise<boolean> {
  const events = store.getSession(sessionId);
  const last = events.at(-1);
  const call = last?.type === "model" ? last.content.find((b) => b.type === "tool_use") : undefined;
  if (last?.type === "model" && !call) return false;

  if (call) {
    try {
      store.emitEvent(sessionId, { type: "tool_result", callId: call.id, text: hands.execute(call.name, call.input), isError: false });
    } catch (error) {
      store.emitEvent(sessionId, { type: "tool_result", callId: call.id, text: String(error), isError: true });
    }
    return true;
  }
  const reply = await llm({ messages: toMessages(events), tools: [SUM_TOOL] });
  store.emitEvent(sessionId, { type: "model", content: reply.content });
  return true;
}

/** 叫醒一個 session，最多走 maxSteps 步。任何一台機器都可以做這件事。 */
export async function wake(store: SessionStore, sessionId: string, llm: Llm, hands: Hands, maxSteps = 20): Promise<"done" | "paused"> {
  for (let i = 0; i < maxSteps; i++) if (!(await step(store, sessionId, llm, hands))) return "done";
  return "paused";
}

// ---- 示範 ----

export const RESOURCES: Resources = { files: { "orders.csv": "id,amount\n1042,1200\n1043,900" } };
const SUM = { tool: "sum_amounts", input: { path: "orders.csv" } };

export async function demo() {
  const store = createSessionStore();
  store.create("s1");
  store.emitEvent("s1", { type: "user", text: "這批訂單總共多少錢？" });
  // 第一個 sandbox 第一次執行就掛掉
  const hands = createHands((n) => provision(`sandbox-${n}`, RESOURCES, n === 1 ? 1 : Infinity));

  // harness A：走完 4 步後，這台機器被關掉
  const first = await wake(store, "s1", fakeLlm(SUM, { ...SUM }), hands, 4);
  const atCrash = store.getSession("s1").length;
  // harness B：全新的實例，只知道 sessionId
  const llmB = fakeLlm("兩筆訂單，總共 2,100 元。");
  const second = await wake(store, "s1", llmB, hands);

  // 不需要雙手的 session，不會建立 sandbox
  store.create("s2");
  store.emitEvent("s2", { type: "user", text: "你可以幫我做什麼？" });
  const idle = createHands((n) => provision(`idle-${n}`, RESOURCES));
  await wake(store, "s2", fakeLlm("我可以幫你加總訂單金額。"), idle);

  return { events: store.getSession("s1"), first, atCrash, second, sandboxes: hands.created, requestB: llmB.requests[0]!, idleSandboxes: idle.created };
}

/** 對照組：紀錄放在容器裡。容器換新，紀錄也跟著不見。 */
export function coupledContainer() {
  const store = createSessionStore();
  return { store, sandbox: provision("all-in-one", RESOURCES) };
}

export const describe = (e: Event): string => {
  if (e.type === "user") return `使用者：${e.text}`;
  if (e.type === "tool_result") return `${e.isError ? "工具失敗" : "工具結果"}：${e.text}`;
  return e.content.map((b) => (b.type === "tool_use" ? `模型要求：${b.name}(${JSON.stringify(b.input)})` : b.type === "text" ? `模型回答：${b.text}` : b.type)).join("");
};

if (import.meta.main) {
  const old = coupledContainer();
  old.store.create("s1");
  old.store.emitEvent("s1", { type: "user", text: "這批訂單總共多少錢？" });
  try {
    coupledContainer().store.getSession("s1"); // 容器掛掉，換一個新的
  } catch (error) {
    console.log(`全部放在同一個容器，換新之後 → ${error}`);
  }

  const { events, first, atCrash, second, sandboxes, idleSandboxes } = await demo();
  console.log("\n拆開之後");
  events.forEach((e, i) => {
    if (i === atCrash) console.log(`  ---- harness A 被關掉（${first}），harness B 用 sessionId 接手 ----`);
    console.log(`  ${i + 1}. ${describe(e)}`);
  });
  console.log(`  結果：${second}，用過的 sandbox：${sandboxes.join("、")}`);
  console.log(`\n只是聊天的 session，建立了 ${idleSandboxes.length} 個 sandbox`);
}
