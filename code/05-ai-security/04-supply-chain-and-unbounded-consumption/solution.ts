import { createHash } from "node:crypto";
import type { Approval, Budget, BudgetConfig, Manifest, Problem, Refusal, Ticket } from "./exercise.ts";

export function createReviewer(approvals: Record<string, Approval>): (manifest: Manifest) => Problem[] {
  const list = structuredClone(approvals);
  for (const [name, { version, source, sha256 }] of Object.entries(list)) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`${name} 的版本必須是固定的三段數字`);
    if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`${name} 的 sha256 格式不對`);
    if (source.trim() === "") throw new Error(`${name} 缺少來源`);
  }
  return (manifest) => {
    if (!Object.hasOwn(list, manifest.name)) return ["not_approved"];
    const approval = list[manifest.name]!;
    const { scopes } = manifest;
    const checks: [Problem, boolean][] = [
      ["source", manifest.source !== approval.source],
      ["version", manifest.version !== approval.version],
      ["hash", createHash("sha256").update(manifest.content).digest("hex") !== approval.sha256],
      ["scopes_missing", scopes === undefined],
      ["scopes_excessive", scopes?.some((s) => !approval.scopes.includes(s)) ?? false],
    ];
    return checks.filter(([, bad]) => bad).map(([problem]) => problem);
  };
}

const positive = (n: number) => Number.isSafeInteger(n) && n > 0;

type Tenant = {
  used: number; reserved: number; passed: number[]; failures: number;
  openedAt: number | null; // null 代表正常
  trial: number | null; // 冷卻後試的那一次的 id
  round: number; // 第幾次熔斷之後。用來認出熔斷之前送出的請求
};
type Pending = { tenant: Tenant; input: number; maxOutput: number; trial: boolean; round: number };

export function createBudget({ now, ...config }: BudgetConfig): Budget {
  const c = { ...config };
  if (!Object.values(c).every(positive)) throw new Error("設定必須是正整數");
  const tenants = new Map<string, Tenant>();
  const pending = new Map<number, Pending>();
  let nextId = 1, total = 0; // total 包含全部租戶的已使用與預留

  const refuse = (reason: Refusal): Ticket => ({ ok: false, reason });
  return {
    reserve(tenantId, inputTokens, maxOutput) {
      if (typeof tenantId !== "string" || tenantId.trim() === "" || !positive(inputTokens) || !positive(maxOutput)) return refuse("invalid");
      const time = now();
      const tenant = tenants.get(tenantId) ?? { used: 0, reserved: 0, passed: [], failures: 0, openedAt: null, trial: null, round: 0 };
      if (tenant.openedAt !== null && (tenant.trial !== null || time - tenant.openedAt < c.cooldownMs)) return refuse("circuit_open");
      if (inputTokens > c.maxInputTokens || maxOutput > c.maxOutputTokens) return refuse("too_large");
      tenant.passed = tenant.passed.filter((at) => time - at < c.windowMs);
      if (tenant.passed.length >= c.requestsPerWindow) return refuse("rate_limited");
      const cost = inputTokens + maxOutput;
      if (tenant.used + tenant.reserved + cost > c.tenantBudget) return refuse("tenant_budget");
      if (total + cost > c.globalBudget) return refuse("global_budget");

      const id = nextId++;
      tenants.set(tenantId, tenant);
      tenant.passed.push(time);
      tenant.reserved += cost;
      total += cost;
      const trial = tenant.openedAt !== null;
      if (trial) tenant.trial = id;
      pending.set(id, { tenant, input: inputTokens, maxOutput, trial, round: tenant.round });
      return { ok: true, id };
    },
    settle(id, { ok, outputTokens }) {
      const entry = pending.get(id);
      if (!entry) throw new Error("沒有這筆預留，或已經結算");
      if (!Number.isInteger(outputTokens) || outputTokens < 0 || outputTokens > entry.maxOutput) throw new Error("outputTokens 不合理");
      pending.delete(id);
      const { tenant, input, maxOutput, trial, round } = entry;
      tenant.reserved -= input + maxOutput;
      tenant.used += input + outputTokens;
      total -= maxOutput - outputTokens;

      if (trial) {
        tenant.trial = null;
        tenant.failures = 0;
        tenant.openedAt = ok ? null : now();
      } else if (round === tenant.round) {
        tenant.failures = ok ? 0 : tenant.failures + 1;
        if (tenant.failures >= c.failureThreshold) { tenant.openedAt = now(); tenant.round++; }
      }
    },
    usage(tenantId) {
      const { used = 0, reserved = 0 } = tenants.get(tenantId) ?? {};
      return { used, reserved };
    },
  };
}
