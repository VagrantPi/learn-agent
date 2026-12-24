import { isDeepStrictEqual } from "node:util";
import { COLUMNS, OPERATORS, type AuditEntry, type Decision, type Policy, type PolicyConfig, type Request } from "./exercise.ts";

export function createPolicy(config: PolicyConfig): Policy {
  const { now, newToken, approvalTtlMs } = config;
  const { allowedTools, grants, highRisk } = structuredClone({ allowedTools: config.allowedTools, grants: config.grants, highRisk: config.highRisk });
  const approvals = new Map<string, { request: Request; at: number }>();
  const entries: AuditEntry[] = [];
  const pick = ({ role, tool, action, args }: Request): Request => structuredClone({ role, tool, action, args });

  const decide = (request: Request, token?: string): Decision["reason"] => {
    const { role, tool, action } = request;
    if (!Object.hasOwn(allowedTools, tool) || !allowedTools[tool]!.includes(action)) return "unknown_action";
    const name = `${tool}.${action}`;
    if (!Object.hasOwn(grants, role) || !grants[role]!.includes(name)) return "not_granted";
    if (highRisk.includes(name)) {
      const approval = token === undefined ? undefined : approvals.get(token);
      if (!approval || !isDeepStrictEqual(approval.request, request) || !(now() - approval.at < approvalTtlMs)) return "needs_approval";
      approvals.delete(token!);
    }
    return "ok";
  };

  return {
    approve(request) {
      const token = newToken();
      approvals.set(token, { request: pick(request), at: now() });
      return token;
    },
    check(original, token) {
      const request = pick(original);
      const reason = decide(request, token);
      const decision = { allowed: reason === "ok", reason };
      entries.push({ ...request, ...decision });
      return decision;
    },
    audit: () => structuredClone(entries),
  };
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

const safeUrl = (url: string): string | null => {
  // new URL 會默默移除換行和 tab，所以要先檢查原本的文字
  if (/[\s\u0000-\u001F\u007F]/.test(url) || !/^https?:\/\//i.test(url) || !URL.canParse(url)) return null;
  const { href, username, password } = new URL(url);
  return username || password ? null : href;
};

export function renderLink(text: string, url: string): string {
  const href = safeUrl(url);
  return href === null ? escapeHtml(text) : `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${escapeHtml(text)}</a>`;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const onlyKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((k) => keys.includes(k));
const lookup = (table: Record<string, string>, name: unknown): string => {
  if (typeof name !== "string" || !Object.hasOwn(table, name)) throw new Error("不允許的欄位或運算子");
  return table[name]!;
};

export function queryFromModel(text: string, customerId: string, maxChars: number): { sql: string; params: (string | number)[] } {
  if (customerId.trim() === "") throw new Error("缺少 customerId");
  if (text.length > maxChars) throw new Error("內容太長");
  const input: unknown = JSON.parse(text);
  if (!isObject(input) || !onlyKeys(input, ["filters", "orderBy"]) || !Array.isArray(input.filters)) throw new Error("格式不對");
  const where = ["customer_id = ?"];
  const params: (string | number)[] = [customerId];
  for (const filter of input.filters as unknown[]) {
    if (!isObject(filter) || !onlyKeys(filter, ["field", "op", "value"])) throw new Error("filter 格式不對");
    const { field, op, value } = filter;
    if (typeof value !== "string" && !(typeof value === "number" && Number.isFinite(value))) throw new Error("value 必須是字串或數字");
    where.push(`${lookup(COLUMNS, field)} ${lookup(OPERATORS, op)} ?`);
    params.push(value);
  }
  const order = input.orderBy === undefined ? "" : ` ORDER BY ${lookup(COLUMNS, input.orderBy)}`;
  return { sql: `SELECT id FROM orders WHERE ${where.join(" AND ")}${order} LIMIT 50`, params };
}
