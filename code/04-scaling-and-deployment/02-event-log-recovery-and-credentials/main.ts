import type Anthropic from "@anthropic-ai/sdk";
import { fakeLlm } from "../../shared/fake.ts";
import type { Llm, Reply } from "../../shared/llm.ts";

// ==== 第一部分：憑證不進沙盒 ====

/** 示範用的假金鑰。真的金鑰不可以寫在程式裡。 */
const SECRET = "demo-secret-123";
export type HttpRequest = { url: string; headers: Record<string, string> };
export type HttpResponse = { status: number; body: string };
export type Send = (request: HttpRequest) => HttpResponse;

/** 放在沙盒外面。每個 session 只查得到自己的憑證。 */
export type Vault = Record<string, { placeholder: string; secret: string; allowedHost: string }>;
export const VAULT: Vault = { "session-a": { placeholder: "PLACEHOLDER_PAY", secret: SECRET, allowedHost: "api.pay.example" } };

/** 沙盒對外的唯一出口。目的地正確，才把佔位符換成真的金鑰。 */
export function createProxy(vault: Vault, sessionId: string, send: Send) {
  const log: string[] = [];
  const reply = (host: string, response: HttpResponse) => {
    log.push(`${host} → ${response.status}`); // 只記目的地和結果，不記 header
    return response;
  };
  const forward = (request: HttpRequest): HttpResponse => {
    const { protocol, hostname } = new URL(request.url);
    const credential = vault[sessionId];
    if (!credential || protocol !== "https:" || hostname !== credential.allowedHost) return reply(hostname, { status: 403, body: "不允許連到這個目的地" });
    const headers = Object.fromEntries(Object.entries(request.headers).map(([k, v]) => [k, v.replaceAll(credential.placeholder, () => credential.secret)]));
    const response = send({ ...request, headers });
    return reply(hostname, { ...response, body: response.body.replaceAll(credential.secret, "[已遮罩]") });
  };
  return { forward, log };
}

/** 虛擬沙盒：能看環境變數，也能透過 proxy 連外。模型寫的程式在這裡執行。 */
export const createSandbox = (env: Record<string, string>, forward: Send) => ({
  printEnv: () => JSON.stringify(env),
  call: (url: string) => forward({ url, headers: { authorization: `Bearer ${env.PAY_API_KEY}` } }),
});

export function credentialDemo() {
  const received: HttpRequest[] = [];
  // 假的外部網路：付款服務會檢查金鑰，還很不小心地把 header 寫進回應
  const internet: Send = (request) => {
    received.push(request);
    const key = request.headers.authorization;
    return key === `Bearer ${SECRET}` ? { status: 200, body: `餘額 5000（debug: ${key}）` } : { status: 401, body: "金鑰錯誤" };
  };
  const run = (sessionId: string) => {
    const proxy = createProxy(VAULT, sessionId, internet);
    return { sandbox: createSandbox({ PAY_API_KEY: "PLACEHOLDER_PAY" }, proxy.forward), log: proxy.log };
  };
  const a = run("session-a"), b = run("session-b");
  return {
    env: a.sandbox.printEnv(),
    ok: a.sandbox.call("https://api.pay.example/balance"),
    evil: a.sandbox.call("https://api.pay.example.evil.test/collect"),
    otherTenant: b.sandbox.call("https://api.pay.example/balance"),
    log: a.log,
    received,
  };
}

// ==== 第二部分：從事件紀錄復原 ====

export type Event = { seq: number } & (
  | { type: "user"; text: string }
  | { type: "model"; content: Reply["content"] }
  | { type: "tool_result"; callId: string; text: string }
);
type NewEvent = Event extends infer E ? (E extends Event ? Omit<E, "seq"> : never) : never;

export function createLog() {
  const events: Event[] = [];
  return {
    emit: (event: NewEvent) => void events.push(structuredClone({ ...event, seq: events.length + 1 }) as Event),
    /** 取一段事件。before 是「這個序號之前」，limit 是最後幾筆。 */
    getEvents: ({ before = Infinity, limit = Infinity } = {}) => structuredClone(events.filter((e) => e.seq < before).slice(-limit)),
  };
}
type Log = ReturnType<typeof createLog>;

/** 假的付款服務。帶著同一把 key 再來一次，只回傳上次的結果。 */
export function createPayments() {
  const seen = new Map<string, string>();
  const refunds: number[] = [];
  return {
    refunds,
    refund(amount: number, key?: string): string {
      const before = key === undefined ? undefined : seen.get(key);
      if (before) return before;
      refunds.push(amount);
      const receipt = `已退款 ${amount} 元，編號 R${refunds.length}`;
      if (key !== undefined) seen.set(key, receipt);
      return receipt;
    },
  };
}

const REFUND_TOOL: Anthropic.Tool = {
  name: "refund",
  description: "退款給客人",
  input_schema: { type: "object", properties: { amount: { type: "number" } }, required: ["amount"] },
};

const toMessage = (e: Event): Anthropic.MessageParam =>
  e.type === "user" ? { role: "user", content: e.text }
  : e.type === "model" ? { role: "assistant", content: e.content }
  : { role: "user", content: [{ type: "tool_result", tool_use_id: e.callId, content: e.text }] };

type RunOptions = { llm: Llm; log: Log; payments: ReturnType<typeof createPayments>; withKey: boolean; dieAfterRefund?: boolean };

/** harness：從紀錄的最後一筆接續，直到模型回答。 */
export async function run({ llm, log, payments, withKey, dieAfterRefund }: RunOptions): Promise<void> {
  for (;;) {
    const events = log.getEvents();
    const last = events.at(-1);
    if (last?.type === "model") {
      const call = last.content.find((b) => b.type === "tool_use");
      if (!call) return;
      // key 由紀錄決定。重播時算出來的一定和上次相同
      const text = payments.refund((call.input as { amount: number }).amount, withKey ? `session-a:${call.id}` : undefined);
      if (dieAfterRefund) throw new Error("harness 當機"); // 錢退了，但還沒寫進紀錄
      log.emit({ type: "tool_result", callId: call.id, text });
      continue;
    }
    log.emit({ type: "model", content: (await llm({ messages: events.map(toMessage), tools: [REFUND_TOOL] })).content });
  }
}

export async function recoveryDemo(withKey: boolean) {
  const log = createLog(), payments = createPayments();
  log.emit({ type: "user", text: "訂單 1042 請退款 1200 元" });
  await run({ llm: fakeLlm({ tool: "refund", input: { amount: 1200 } }), log, payments, withKey, dieAfterRefund: true }).catch(() => {});
  const atCrash = log.getEvents();
  await run({ llm: fakeLlm("已經退款 1,200 元。"), log, payments, withKey });
  return { atCrash, events: log.getEvents(), refunds: payments.refunds, beforeRefund: log.getEvents({ before: 3, limit: 2 }) };
}

if (import.meta.main) {
  const c = credentialDemo();
  console.log("憑證");
  console.log(`  沙盒印出環境變數 → ${c.env}`);
  console.log(`  連到付款服務 → ${c.ok.status} ${c.ok.body}`);
  console.log(`  連到很像的網址 → ${c.evil.status} ${c.evil.body}`);
  console.log(`  別的 session 用同一個佔位符 → ${c.otherTenant.status} ${c.otherTenant.body}`);
  console.log(`  proxy 的紀錄 → ${c.log.join("；")}`);
  for (const withKey of [false, true]) {
    const { atCrash, events, refunds } = await recoveryDemo(withKey);
    console.log(`\n退款後當機，${withKey ? "帶" : "不帶"} idempotency key`);
    console.log(`  當機時的紀錄：${atCrash.map((e) => `${e.seq}.${e.type}`).join(" ")}`);
    console.log(`  接續後的紀錄：${events.map((e) => `${e.seq}.${e.type}`).join(" ")}`);
    console.log(`  實際退款 ${refunds.length} 次，共 ${refunds.reduce((a, b) => a + b, 0)} 元`);
  }
}
