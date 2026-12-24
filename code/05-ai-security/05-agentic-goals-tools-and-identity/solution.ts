import { open, seal, type Authority, type AuthorityConfig, type Call, type Grant, type Refusal, type Scope } from "./exercise.ts";

type Claims = Grant & { id: string; ancestors: string[] };

const isText = (value: unknown) => typeof value === "string" && value.trim() !== "";
const isCount = (value: unknown, min: number) => Number.isSafeInteger(value) && (value as number) >= min;
const isList = (value: unknown) => Array.isArray(value) && value.length > 0 && value.every((item) => isText(item) && !item.includes("*"));

export function createAuthority(config: AuthorityConfig): Authority {
  const { secret, maxTtlMs, now, newId } = config;
  const revoked = new Set<string>();
  const used = new Map<string, number>();
  const limits = new Map<string, number>(); // 每張權杖的次數上限，檢查下游時也要用到

  const read = (token: string) => open(token, secret) as Claims | undefined;
  const lineage = (claims: Claims) => [claims.id, ...claims.ancestors];

  const sign = (limit: Scope, grant: Grant, ancestors: string[]) => {
    const { tenantId, actions, resources, maxAmount, maxCalls, expiresAt, agentId, goalId } = grant;
    if (![tenantId, agentId, goalId].every(isText) || !isList(actions) || !isList(resources)) throw new Error("權限的內容不完整");
    if (!isCount(maxAmount, 0) || !isCount(maxCalls, 1) || !isCount(expiresAt, 0)) throw new Error("數字不合法");
    if (expiresAt <= now() || expiresAt > now() + maxTtlMs) throw new Error("有效時間不合法");
    const within =
      tenantId === limit.tenantId &&
      actions.every((a) => limit.actions.includes(a)) &&
      resources.every((r) => limit.resources.includes(r)) &&
      maxAmount <= limit.maxAmount && maxCalls <= limit.maxCalls && expiresAt <= limit.expiresAt;
    if (!within) throw new Error("不可以交出自己沒有的權限");
    const claims: Claims = { tenantId, actions, resources, maxAmount, maxCalls, expiresAt, agentId, goalId, id: newId(), ancestors };
    limits.set(claims.id, maxCalls);
    return seal(claims, secret);
  };

  const refuse = (token: string, call: Call): Refusal | undefined => {
    const { agentId, goalId, tenantId, action, resource, amount } = call;
    if (![agentId, goalId, tenantId, action, resource].every(isText) || !isCount(amount, 0)) return "invalid_call";
    const claims = read(token);
    if (!claims) return "invalid_token";
    if (lineage(claims).some((id) => revoked.has(id))) return "revoked";
    if (!(now() < claims.expiresAt)) return "expired";
    if (agentId !== claims.agentId) return "wrong_agent";
    if (goalId !== claims.goalId) return "wrong_goal";
    if (tenantId !== claims.tenantId) return "wrong_tenant";
    if (!claims.actions.includes(action)) return "action";
    if (!claims.resources.includes(resource)) return "resource";
    if (amount > claims.maxAmount) return "amount";
    if (lineage(claims).some((id) => (used.get(id) ?? 0) >= limits.get(id)!)) return "call_limit";
    return undefined;
  };

  return {
    issue: (user, grant) => sign(user, grant, []),
    delegate(token, grant) {
      const parent = read(token);
      if (!parent || lineage(parent).some((id) => revoked.has(id)) || !(now() < parent.expiresAt)) throw new Error("手上的權杖已經不能用");
      if (grant.goalId !== parent.goalId) throw new Error("不可以改變目標");
      return sign(parent, grant, lineage(parent));
    },
    check(token, call) {
      const reason = refuse(token, call);
      if (reason) return { allowed: false, reason };
      for (const id of lineage(read(token)!)) used.set(id, (used.get(id) ?? 0) + 1);
      return { allowed: true };
    },
    revoke(token) {
      const claims = read(token);
      if (!claims) throw new Error("權杖無效");
      revoked.add(claims.id);
    },
  };
}
