import type { Call, Config, Entry, Failure, Gateway, Price, Request, Result, Total, Usage } from "./exercise.ts";

const FIELDS = ["requestId", "tenantId", "feature", "tier", "prompt"] as const;
const isCount = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
const valid = (counts: Usage | Price | undefined) => counts !== undefined && isCount(counts.input) && isCount(counts.cached) && isCount(counts.output);
const canFallback = (error: Failure) => error === "timeout" || error === 429 || (typeof error === "number" && error >= 500 && error <= 599);

export function createGateway(config: Config, call: Call): Gateway {
  const { prices, routes, allowed } = structuredClone(config);
  for (const [id, price] of Object.entries(prices)) if (!valid(price)) throw new Error(`${id} 的價格不合法`);
  for (const id of Object.values(routes).flat()) if (!Object.hasOwn(prices, id)) throw new Error(`${id} 沒有價格`);

  const entries: Entry[] = [];
  const running = new Map<string, { request: Request; result: Promise<Result> }>(); // 執行中或已經成功的

  async function run(request: Request): Promise<Result> {
    const candidates = routes[request.tier].filter((id) => allowed[request.tenantId]!.includes(id));
    const failures: Result["failures"] = [];
    if (candidates.length === 0) return { status: "not_allowed", provider: null, text: null, failures };
    for (const provider of candidates) {
      const reply = await call(provider, { ...request });
      if (!reply.ok) {
        failures.push({ provider, error: reply.error });
        if (canFallback(reply.error)) continue;
        return { status: "stopped", provider: null, text: null, failures };
      }
      if (!valid(reply.usage)) throw new Error(`${provider} 回報的用量不合法`);
      const { input, cached, output } = reply.usage, price = prices[provider]!;
      const costMicro = Math.ceil((input * price.input + cached * price.cached + output * price.output) / 1_000_000);
      const { requestId, tenantId, feature } = request;
      entries.push({ requestId, tenantId, feature, provider, input, cached, output, costMicro });
      return { status: "ok", provider, text: reply.text, failures };
    }
    return { status: "exhausted", provider: null, text: null, failures };
  }

  return {
    async handle(input) {
      const request = { ...input };
      for (const field of ["requestId", "tenantId", "feature"] as const) if (!request[field]?.trim()) throw new Error(`${field} 不可以是空白`);
      if (!Object.hasOwn(allowed, request.tenantId)) throw new Error(`未知的租戶：${request.tenantId}`);
      const { requestId } = request;
      let job = running.get(requestId);
      if (job && FIELDS.some((field) => job!.request[field] !== request[field])) throw new Error(`${requestId} 已經用在不同的請求`);
      if (!job) {
        job = { request, result: run(request) };
        running.set(requestId, job);
        const forget = () => running.delete(requestId);
        job.result.then((result) => { if (result.status !== "ok") forget(); }, forget);
      }
      return structuredClone(await job.result);
    },
    ledger: () => structuredClone(entries),
    totals(by) {
      const sums = new Map<string, Total>();
      for (const entry of entries) {
        const sum = sums.get(entry[by]) ?? { requests: 0, costMicro: 0 };
        sums.set(entry[by], { requests: sum.requests + 1, costMicro: sum.costMicro + entry.costMicro });
      }
      return Object.fromEntries(sums);
    },
  };
}
