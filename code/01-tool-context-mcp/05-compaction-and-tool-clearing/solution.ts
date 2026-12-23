import type { Options, State } from "./exercise.ts";
import { historyTokens, splitRounds, type Message } from "./main.ts";

const LABELS = { decisions: "決策：", openIssues: "待解：", details: "細節：" };
const SOLVED = "已解決：";
const SUMMARY = /\n*<summary>\n([\s\S]*?)\n<\/summary>/;

export function clearOldToolResults(history: Message[], keepRounds: number): Message[] {
  const { task, rounds } = splitRounds(history);
  const old = rounds.length - keepRounds;
  // 從 tool_use 找出每個結果是查什麼得到的
  const calls = new Map<string, string>();
  for (const m of history) {
    if (typeof m.content === "string") continue;
    for (const b of m.content) if (b.type === "tool_use") calls.set(b.id, `${b.name}(${JSON.stringify(b.input)})`);
  }
  const clear = (m: Message): Message => {
    if (m.role !== "user" || typeof m.content === "string") return m;
    return {
      ...m,
      content: m.content.map((b) => {
        if (b.type !== "tool_result" || b.is_error) return b;
        const placeholder = `[已清除 ${calls.get(b.tool_use_id)} 的結果，需要時可以再呼叫一次]`;
        const original = typeof b.content === "string" ? b.content : JSON.stringify(b.content ?? "");
        return placeholder.length < original.length ? { ...b, content: placeholder } : b;
      }),
    };
  };
  return [task, ...rounds.flatMap((round, i) => (i < old ? round.map(clear) : round))];
}

export function extractState(history: Message[]): State {
  const previous = String(history[0]?.content ?? "").match(SUMMARY)?.[1] ?? "";
  const said = history.flatMap((m) => {
    if (m.role !== "assistant") return [];
    return typeof m.content === "string" ? [m.content] : m.content.flatMap((b) => (b.type === "text" ? [b.text] : []));
  });
  const found = { decisions: new Set<string>(), openIssues: new Set<string>(), details: new Set<string>() };
  for (const line of [previous, ...said].join("\n").split("\n").map((l) => l.trim())) {
    if (line.startsWith(SOLVED)) found.openIssues.delete(line.slice(SOLVED.length));
    for (const key of ["decisions", "openIssues", "details"] as const) {
      if (line.startsWith(LABELS[key])) found[key].add(line.slice(LABELS[key].length));
    }
  }
  return { decisions: [...found.decisions], openIssues: [...found.openIssues], details: [...found.details] };
}

export function compactContext(history: Message[], { maxTokens, keepRounds }: Options): Message[] {
  if (historyTokens(history) <= maxTokens) return history;
  const cleared = clearOldToolResults(history, keepRounds);
  if (historyTokens(cleared) <= maxTokens) return cleared;

  const { task, rounds } = splitRounds(history);
  const cut = Math.max(0, rounds.length - keepRounds);
  const state = extractState([task, ...rounds.slice(0, cut).flat()]);
  const lines = (["decisions", "openIssues", "details"] as const).flatMap((key) => state[key].map((text) => LABELS[key] + text));
  if (lines.length === 0) throw new Error("較早的輪次沒有任何可保留的狀態，請先確認 agent 有記錄重點");

  const content = `${String(task.content).replace(SUMMARY, "")}\n\n<summary>\n${lines.join("\n")}\n</summary>`;
  const compacted: Message[] = [{ role: "user", content }, ...rounds.slice(cut).flat()];
  const size = historyTokens(compacted);
  if (size > maxTokens) throw new Error(`壓縮後仍需要約 ${size} tokens，超過上限 ${maxTokens}。請減少 keepRounds 或提高上限`);
  return compacted;
}
