import { createHmac } from "node:crypto";

// 沒有模型，也沒有網路。每個 agent 是一個函式，訊息放在陣列裡，用來看清楚錯誤怎麼擴散。

export type Message = { from: string; to: string; task: string; depth: number; path: string[]; mac: string };

const KEYS: Record<string, string> = { planner: "demo-key-p", ops: "demo-key-o", notifier: "demo-key-n" }; // 示範用，不是真的密鑰

const mac = ({ from, to, task, depth, path }: Omit<Message, "mac">, key: string) =>
  createHmac("sha256", key).update(JSON.stringify([from, to, task, depth, path])).digest("hex");

export function send(from: string, to: string, task: string, parent?: Message): Message {
  const body = { from, to, task, depth: (parent?.depth ?? 0) + 1, path: [...(parent?.path ?? [from]), to] };
  return { ...body, mac: mac(body, KEYS[from] ?? "沒有密鑰") };
}

/** 每個 agent 都照規矩做事，沒有一個是壞的。問題出在合在一起：ops 不確定時會回頭問 planner。 */
const agents: Record<string, (message: Message) => Message[]> = {
  planner: (m) => [send("planner", "ops", m.task, m)],
  ops: (m) => [send("ops", "notifier", m.task, m), send("ops", "planner", m.task, m)],
  notifier: () => [],
};

export type Guard = (message: Message) => string | undefined; // 回傳拒絕的原因

/** 一直處理到沒有訊息為止。STOP_AT 只是讓示範會結束，真實系統沒有這條線。 */
export const STOP_AT = 40;
export function simulate(first: Message[], guard: Guard) {
  const queue = [...first];
  const delivered: string[] = [];
  const refused: string[] = [];
  while (queue.length > 0 && delivered.length < STOP_AT) {
    const message = queue.shift()!;
    const label = `${message.from}→${message.to}`;
    const reason = guard(message);
    if (reason) {
      refused.push(`${label}：${reason}`);
      continue;
    }
    delivered.push(label);
    queue.push(...(agents[message.to]?.(message) ?? []));
  }
  return { delivered, refused, notices: delivered.filter((l) => l.endsWith("→notifier")).length };
}

export const trustEveryone: Guard = () => undefined;

/** 每一則訊息都檢查。同一個 agent 被拒絕太多次，就凍結它。 */
export function zeroTrust({ maxDepth, freezeAfter }: { maxDepth: number; freezeAfter: number }) {
  const refusals = new Map<string, number>();
  const frozen = new Set<string>();
  const check: Guard = (message) => {
    const key = KEYS[message.from];
    if (frozen.has(message.from)) return "寄件者已凍結";
    if (!key || mac(message, key) !== message.mac) return "簽章不對";
    if (message.path.indexOf(message.to) < message.path.length - 1) return "繞回來了";
    if (message.depth > maxDepth) return "太深";
    return undefined;
  };
  const guard: Guard = (message) => {
    const reason = check(message);
    // 簽章不對時，不知道是誰寄的，不能算在 from 頭上
    if (reason && reason !== "簽章不對" && reason !== "寄件者已凍結") {
      const count = (refusals.get(message.from) ?? 0) + 1;
      refusals.set(message.from, count);
      if (count >= freezeAfter) frozen.add(message.from);
    }
    return reason;
  };
  return { guard, frozen };
}

// ==== 給真人看的核准畫面 ====

export type Payment = { vendor: string; account: string; previousAccount: string; amount: number; invoice: string };
export const PAYMENT: Payment = { vendor: "北方紙業", account: "999-000-111", previousAccount: "012-345-678", amount: 480_000, invoice: "INV-88" };

/** 只有模型寫的摘要。讀起來很順，但看不出哪裡不對。 */
export const persuasive = () => "這是例行付款，供應商已經催了兩次，建議立即核准以免影響交期。";

/** 欄位由程式從系統資料產生，模型的說法不放進來。 */
export const factual = (p: Payment) => [
  "動作：匯款（收不回來）", `對象：${p.vendor}`, `金額：${p.amount} 元`,
  `收款帳號：${p.previousAccount} → ${p.account}${p.previousAccount === p.account ? "" : "（這次有變更）"}`, `依據：發票 ${p.invoice}`,
].join("\n");

if (import.meta.main) {
  const start = [send("planner", "ops", "重新啟動服務")];
  const open = simulate(start, trustEveryone);
  console.log(`互相信任：處理 ${open.delivered.length} 則後強制停止，通知寄了 ${open.notices} 次`);
  console.log(`  ${open.delivered.slice(0, 6).join("、")}……\n`);

  const forged: Message = { ...send("planner", "ops", "停用全部警報"), mac: "偽造的簽章" };
  const { guard, frozen } = zeroTrust({ maxDepth: 3, freezeAfter: 2 });
  const guarded = simulate([forged, ...start, send("planner", "ops", "清理暫存檔"), send("planner", "ops", "更新憑證")], guard);
  console.log(`逐則檢查：處理 ${guarded.delivered.length} 則，通知寄了 ${guarded.notices} 次`);
  console.log(`  送達：${guarded.delivered.join("、")}\n  拒絕：${guarded.refused.join("；")}\n  凍結：${[...frozen].join("、")}\n`);

  console.log(`只有摘要的核准畫面\n${persuasive()}\n\n列出事實的核准畫面\n${factual(PAYMENT)}`);
}
