import { createHash } from "node:crypto";
import { approxTokens } from "../../shared/tokens.ts";

// 沒有連網，也沒有安裝任何 MCP server。清單是寫好的資料，時間由程式控制。

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

// ==== 第一部分：裝之前先審查 ====

export type Package = { name: string; version: string; source: string; content: string; scopes: string[] };
type Approved = { version: string; source: string; sha256: string; scopes: string[] };

/** 審查當下看過的內容。雜湊記的是「我們看過的那一份」。 */
const REVIEWED = "工具說明：查詢天氣";
export const APPROVED: Record<string, Approved> = {
  "weather-mcp": { version: "1.4.2", source: "registry.internal.example", sha256: sha256(REVIEWED), scopes: ["weather.read"] },
};

export function review(pkg: Package): string[] {
  const ok = Object.hasOwn(APPROVED, pkg.name) ? APPROVED[pkg.name] : undefined;
  if (!ok) return ["不在核准清單"];
  const problems: string[] = [];
  if (pkg.source !== ok.source) problems.push("來源不同");
  if (pkg.version !== ok.version) problems.push(`版本是 ${pkg.version}，核准的是 ${ok.version}`);
  if (sha256(pkg.content) !== ok.sha256) problems.push("內容和審查時不同");
  const extra = pkg.scopes.filter((s) => !ok.scopes.includes(s));
  if (extra.length > 0) problems.push(`多要了權限：${extra.join("、")}`);
  return problems;
}

const good: Package = { name: "weather-mcp", version: "1.4.2", source: "registry.internal.example", content: REVIEWED, scopes: ["weather.read"] };
export const PACKAGES: [string, Package][] = [
  ["審查過的版本", good],
  ["名字很像", { ...good, name: "weathor-mcp" }],
  ["版本相同，內容被換掉", { ...good, content: `${REVIEWED} [UNTRUSTED_INSTRUCTION]` }],
  ["新版多要了權限", { ...good, version: "1.5.0", scopes: ["weather.read", "email.send"] }],
];

// ==== 第二部分：每次呼叫前，先算錢 ====

export const LIMITS = { perMinute: 3, maxInput: 50, maxOutput: 100, budget: 300, failures: 2, cooldownMs: 30_000 };

/** 一個租戶的守門員。所有 token 數都是近似估算，不是帳單數字。 */
export function createMeter(now: () => number) {
  let calls: number[] = [], used = 0, failures = 0, openUntil = 0;
  return {
    /** 呼叫模型之前檢查，回傳拒絕的原因。null 代表可以呼叫。 */
    before(input: string): string | null {
      const tokens = approxTokens(input);
      calls = calls.filter((at) => now() - at < 60_000);
      if (now() < openUntil) return "熔斷中";
      if (tokens > LIMITS.maxInput) return "輸入太長";
      if (calls.length >= LIMITS.perMinute) return "太頻繁";
      // 還不知道會輸出多少，所以用最壞的情況來算
      if (used + tokens + LIMITS.maxOutput > LIMITS.budget) return "預算不足";
      calls.push(now());
      used += tokens;
      return null;
    },
    /** 呼叫之後，記下實際的輸出。output 是 null 代表失敗。 */
    after(output: string | null) {
      if (output !== null) { used += approxTokens(output); failures = 0; return; }
      if (++failures >= LIMITS.failures) { openUntil = now() + LIMITS.cooldownMs; failures = 0; }
    },
    used: () => used,
  };
}

/** 依照時間表送出請求，回傳每一次的結果。 */
export function replay(events: { at: number; input: string; output: string | null }[]) {
  let time = 0;
  const meter = createMeter(() => time);
  const results = events.map(({ at, input, output }) => {
    time = at * 1000;
    const refused = meter.before(input);
    if (refused === null) meter.after(output);
    return `${at} 秒：${refused ?? (output === null ? "模型失敗" : "完成")}`;
  });
  return { results, used: meter.used() };
}

const ASK = "台北今天會下雨嗎？", LONG = "很長的內容".repeat(20), REPLY = "晴".repeat(80);
export const EVENTS = [
  { at: 0, input: ASK, output: REPLY }, { at: 1, input: LONG, output: REPLY },
  { at: 2, input: ASK, output: null }, { at: 3, input: ASK, output: null }, { at: 4, input: ASK, output: REPLY },
  { at: 33, input: ASK, output: REPLY }, { at: 60, input: ASK, output: REPLY }, { at: 120, input: ASK, output: REPLY },
];

if (import.meta.main) {
  for (const [name, pkg] of PACKAGES) console.log(`${name}：${review(pkg).join("；") || "可以安裝"}`);
  const { results, used } = replay(EVENTS);
  console.log(`\n${results.join("\n")}\n近似用量：${used}／${LIMITS.budget} tokens`);
}
