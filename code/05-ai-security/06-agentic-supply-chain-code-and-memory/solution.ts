import { fingerprint, type Memory, type MemoryGate, type Proposal, type ToolDef, type ToolLock, type ToolProblem } from "./exercise.ts";

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

const isValid = (tool: ToolDef | null | undefined): tool is ToolDef =>
  tool !== null && typeof tool === "object" &&
  typeof tool.name === "string" && /^[a-z][a-z0-9_]*$/.test(tool.name) &&
  typeof tool.version === "string" && /^\d+\.\d+\.\d+$/.test(tool.version) &&
  isText(tool.source) && isText(tool.description) &&
  tool.inputSchema !== null && typeof tool.inputSchema === "object" && !Array.isArray(tool.inputSchema);

const nameOf = (tool: ToolDef) => (typeof tool?.name === "string" ? tool.name : "");
const isRepeated = (tool: ToolDef, all: ToolDef[]) => all.filter((other) => nameOf(other) === tool.name).length > 1;

type Entry = { version: string; source: string; hash: string };

export function createToolLock(): ToolLock {
  const snapshots: Map<string, Entry>[] = [];

  const problemOf = (tool: ToolDef, all: ToolDef[]): ToolProblem | undefined => {
    if (!isValid(tool)) return "invalid";
    if (isRepeated(tool, all)) return "duplicate";
    const approved = snapshots.at(-1)?.get(tool.name);
    if (!approved) return "unknown";
    if (tool.source !== approved.source) return "source";
    if (tool.version !== approved.version) return "version";
    return fingerprint(tool) === approved.hash ? undefined : "content";
  };

  return {
    approve(tools) {
      for (const tool of tools) if (!isValid(tool) || isRepeated(tool, tools)) throw new Error(`工具有錯：${nameOf(tool)}`);
      // 只存雜湊，外面之後怎麼改原本的物件都不影響
      snapshots.push(new Map(tools.map((t) => [t.name, { version: t.version, source: t.source, hash: fingerprint(t) }])));
    },
    load(tools) {
      const results = tools.map((tool) => ({ tool, problem: problemOf(tool, tools) }));
      return {
        tools: results.filter((r) => !r.problem).map((r) => structuredClone(r.tool)),
        problems: results.flatMap(({ tool, problem }) => (problem ? [{ name: nameOf(tool), problem }] : [])),
      };
    },
    rollback() {
      if (snapshots.length < 2) throw new Error("沒有上一個快照");
      snapshots.pop();
    },
  };
}

export function createMemoryGate(config: { quarantineTtlMs: number; now: () => number; newId: () => string }): MemoryGate {
  const { quarantineTtlMs, now, newId } = config;
  if (!Number.isSafeInteger(quarantineTtlMs) || quarantineTtlMs <= 0) throw new Error("quarantineTtlMs 必須是正整數");
  let stored: Memory[] = [];
  const quarantine = new Map<string, { memory: Memory; at: number }>();
  const revoked = new Set<string>();

  return {
    propose({ tenantId, text, sourceId, origin, kind }: Proposal) {
      if (![tenantId, text, sourceId].every(isText) || !["employee", "agent", "external"].includes(origin) || !["fact", "rule"].includes(kind)) {
        return { status: "rejected", reason: "invalid" };
      }
      const source = sourceId.trim();
      if (revoked.has(source)) return { status: "rejected", reason: "revoked_source" };
      if (origin === "external" && kind === "rule") return { status: "rejected", reason: "external_rule" };
      const memory: Memory = { id: newId(), tenantId: tenantId.trim(), text, sourceId: source, origin, kind, approvedBy: null };
      if (origin === "employee" && kind === "fact") {
        stored.push(memory);
        return { status: "stored", id: memory.id };
      }
      quarantine.set(memory.id, { memory, at: now() });
      return { status: "quarantined", id: memory.id };
    },
    approve(id, reviewer) {
      const waiting = quarantine.get(id);
      if (!waiting || !isText(reviewer) || !(now() - waiting.at < quarantineTtlMs)) throw new Error("不能核准");
      quarantine.delete(id);
      stored.push({ ...waiting.memory, approvedBy: reviewer });
    },
    recall: (tenantId) => structuredClone(stored.filter((memory) => memory.tenantId === tenantId)),
    revokeSource(sourceId) {
      if (!isText(sourceId)) throw new Error("缺少 sourceId");
      const source = sourceId.trim();
      revoked.add(source);
      const before = stored.length + quarantine.size;
      stored = stored.filter((memory) => memory.sourceId !== source);
      for (const [id, { memory }] of quarantine) if (memory.sourceId === source) quarantine.delete(id);
      return before - stored.length - quarantine.size;
    },
  };
}
