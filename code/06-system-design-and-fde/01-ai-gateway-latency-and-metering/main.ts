import { fakeLlm } from "../../shared/fake.ts";
import { ask, type Llm } from "../../shared/llm.ts";

// 所有模型呼叫都走同一個 gateway：依任務選模型、暫時故障就換備援、每筆費用只記一次。
// 供應商、價格與毫秒數都是示範值。時間是加出來的，沒有真的等待，也沒有網路。

export type Usage = { input: number; cached: number; output: number }; // 三個數字不重疊，cached 是從 prompt cache 讀取的
export type Price = Usage; // 每 100 萬 token 要多少 micro-USD。1 USD = 1,000,000 micro-USD
export type Failure = number | "timeout" | "policy_block"; // 數字是 HTTP 狀態碼
type Outcome = { error: Failure; afterMs: number } | { text: string; usage: Usage; ttftMs: number; tpotMs: number };
export type Provider = { id: string; price: Price; llm: Llm; outcomes: Outcome[] };

/** 模擬的供應商。成功的回覆由 fakeLlm 提供，失敗的不會走到模型。 */
export const provider = (id: string, price: Price, ...outcomes: Outcome[]): Provider => ({
  id, price, outcomes: [...outcomes],
  llm: fakeLlm(...outcomes.flatMap((o) => ("text" in o ? [o.text] : []))),
});

/** 費用只在最後進位一次，結果一定是整數。 */
export const costMicro = (usage: Usage, price: Price): number =>
  Math.ceil((usage.input * price.input + usage.cached * price.cached + usage.output * price.output) / 1_000_000);

/** 只有暫時的錯誤才換一家。其他錯誤要讓人看見並修正，不要用備援蓋過去。 */
export const canFallback = (error: Failure): boolean =>
  error === "timeout" || error === 429 || (typeof error === "number" && error >= 500 && error <= 599);

export type Tier = "small" | "large";
export type Request = { requestId: string; tenantId: string; feature: string; tier: Tier; prompt: string };
export type LedgerEntry = Usage & { requestId: string; tenantId: string; feature: string; provider: string; costMicro: number };
export type Result = { text: string; path: string[]; ttftMs: number; totalMs: number };

export class Gateway {
  readonly ledger = new Map<string, LedgerEntry>();
  readonly #done = new Map<string, Result>();
  readonly #routes: Record<Tier, Provider[]>;
  readonly #allowed: Record<string, string[]>;
  constructor(routes: Record<Tier, Provider[]>, allowed: Record<string, string[]>) {
    this.#routes = routes;
    this.#allowed = allowed;
  }

  async handle(request: Request): Promise<Result> {
    const before = this.#done.get(request.requestId);
    if (before) return before; // 同一個請求重送：不再呼叫，也不再記帳

    const candidates = this.#routes[request.tier].filter((p) => this.#allowed[request.tenantId]?.includes(p.id));
    const path: string[] = [];
    let waited = 0; // 前面失敗花掉的時間，使用者也在等
    for (const p of candidates) {
      const outcome = p.outcomes.shift();
      if (!outcome) throw new Error(`${p.id} 的劇本用完了`);
      if ("error" in outcome) {
        path.push(`${p.id}：${outcome.error}`);
        waited += outcome.afterMs;
        if (canFallback(outcome.error)) continue;
        return { text: "這個請求無法處理，請修改內容後再試。", path, ttftMs: waited, totalMs: waited };
      }
      const text = await ask(p.llm, "你是客服助理。", request.prompt);
      const { requestId, tenantId, feature } = request;
      this.ledger.set(requestId, { requestId, tenantId, feature, provider: p.id, ...outcome.usage, costMicro: costMicro(outcome.usage, p.price) });
      const ttftMs = waited + outcome.ttftMs;
      const result = { text, path: [...path, `${p.id}：成功`], ttftMs, totalMs: ttftMs + outcome.tpotMs * (outcome.usage.output - 1) };
      this.#done.set(requestId, result);
      return result;
    }
    return { text: "目前無法使用 AI 回覆，已轉給真人客服。", path: [...path, "沒有可用的供應商"], ttftMs: waited, totalMs: waited };
  }

  totals(by: "tenantId" | "feature"): Record<string, number> {
    const sums = new Map<string, number>();
    for (const entry of this.ledger.values()) sums.set(entry[by], (sums.get(entry[by]) ?? 0) + entry.costMicro);
    return Object.fromEntries(sums);
  }
}

const LARGE: Price = { input: 3_000_000, cached: 300_000, output: 15_000_000 };
const SMALL: Price = { input: 100_000, cached: 10_000, output: 500_000 };

/** 四個請求，依序遇到：正常、主力 429、重送、主力逾時但備援不合規。 */
export function createDemo() {
  const small = provider("small-a", SMALL, { text: "退款", usage: { input: 200, cached: 0, output: 5 }, ttftMs: 200, tpotMs: 10 });
  const main = provider("large-a", LARGE, { error: 429, afterMs: 50 }, { error: "timeout", afterMs: 3000 });
  const backup = provider("large-b", LARGE, { text: "A2 預計明天送達。", usage: { input: 1000, cached: 4000, output: 101 }, ttftMs: 600, tpotMs: 20 });
  const gateway = new Gateway(
    { small: [small], large: [main, backup] },
    { "shop-a": ["small-a", "large-a", "large-b"], "bank-b": ["small-a", "large-a"] }, // bank-b 沒有和 large-b 簽約
  );
  const reply: Request = { requestId: "r2", tenantId: "shop-a", feature: "客服回覆", tier: "large", prompt: "A2 到哪了？" };
  const requests: [string, Request][] = [
    ["分類，用小模型", { requestId: "r1", tenantId: "shop-a", feature: "分類", tier: "small", prompt: "我要退錢" }],
    ["回覆，主力限流", reply],
    ["同一個請求重送", { ...reply }],
    ["銀行，主力逾時", { requestId: "r3", tenantId: "bank-b", feature: "客服回覆", tier: "large", prompt: "帳戶餘額？" }],
  ];
  return { gateway, requests, backup };
}

if (import.meta.main) {
  const { gateway, requests } = createDemo();
  for (const [title, request] of requests) {
    const { text, path, ttftMs, totalMs } = await gateway.handle(request);
    console.log(`${title}\n  ${path.join(" → ")}\n  第一個字 ${ttftMs} ms，全部 ${totalMs} ms：${text}`);
  }
  console.log("\n帳本：");
  for (const e of gateway.ledger.values()) console.log(`  ${e.requestId} ${e.tenantId} ${e.feature} ${e.provider} input ${e.input} cached ${e.cached} output ${e.output} = ${e.costMicro} micro-USD`);
  console.log("依租戶：", gateway.totals("tenantId"));
  console.log("依功能：", gateway.totals("feature"));
}
