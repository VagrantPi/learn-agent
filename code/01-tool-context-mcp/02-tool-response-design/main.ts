import type { AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { approxTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";

/** 工單系統 API 的原始格式。多數欄位是給程式用的，模型用不到。 */
export type RawTicket = {
  uuid: string;
  thread_ts: string; // 回覆工單時要用的識別碼
  requester_uuid: string;
  requester_name: string;
  avatar_256px_url: string;
  status_code: number;
  mime_type: string;
  created_at: number; // epoch 毫秒
  subject: string;
};
const STATUS = new Map([[1, "處理中"], [2, "等客人回覆"], [3, "已結案"]]);
const FORMATS = ["concise", "detailed"];
const PAGE = 5;

/** 改良前：把 API 的回應原封不動交給模型。 */
export const rawResponse = (rows: RawTicket[]): string => JSON.stringify(rows);

function line(t: RawTicket, detailed: boolean): string {
  const day = new Date(t.created_at).toISOString().slice(0, 10);
  const text = `[${STATUS.get(t.status_code) ?? "未知狀態"}] ${t.requester_name}：${t.subject}（${day}）`;
  return detailed ? `${text} thread_id=${t.thread_ts}` : text;
}

/** 選填參數：沒給就用預設值，給錯就說出可用的選項。 */
export function formatField(input: unknown): "concise" | "detailed" {
  const value = (input as { response_format?: unknown }).response_format ?? "concise";
  if (!FORMATS.includes(value as string)) throw new Error(`response_format 不能是「${value}」。可用的值：${FORMATS.join("、")}`);
  return value as "concise" | "detailed";
}

export function offsetField(input: unknown, total: number): number {
  const value = (input as { offset?: unknown }).offset ?? 0;
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) >= total) {
    throw new Error(`offset 不能是 ${value}。符合條件的共 ${total} 筆，offset 請用 0 到 ${total - 1} 的整數。`);
  }
  return value as number;
}

export function ticketsSearch(rows: RawTicket[]): AgentTool {
  return {
    spec: {
      name: "helpdesk_tickets_search",
      description:
        "用關鍵字搜尋客服工單的主旨，由新到舊，每次最多 5 筆。想知道客人以前反映過什麼時使用。" +
        "只是閱讀就用 concise；接下來要呼叫 helpdesk_tickets_reply 時才用 detailed，它會多附 thread_id。",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          query: { type: "string", description: "主旨裡的關鍵字，例如「耳機」" },
          response_format: { type: "string", enum: FORMATS, description: "預設 concise" },
          offset: { type: "integer", description: "從第幾筆開始，預設 0。照上一次結果的提示填。" },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
    run: (input) => {
      const query = stringField(input, "query");
      const detailed = formatField(input) === "detailed";
      const found = rows.filter((t) => t.subject.includes(query)).sort((a, b) => b.created_at - a.created_at);
      if (found.length === 0) return `沒有主旨包含「${query}」的工單。可以換短一點的關鍵字再試一次。`;
      const offset = offsetField(input, found.length);
      const page = found.slice(offset, offset + PAGE);
      const next = offset + page.length;
      const lines = [`「${query}」共 ${found.length} 筆，這是第 ${offset + 1} 到 ${next} 筆：`, ...page.map((t) => line(t, detailed))];
      if (next < found.length) lines.push(`還有 ${found.length - next} 筆。先用更精確的 query 縮小範圍，真的需要全部才用 offset=${next} 看下一頁。`);
      return lines.join("\n");
    },
  };
}

export const sampleTickets = (count: number): RawTicket[] =>
  Array.from({ length: count }, (_, i) => ({
    uuid: `7c9e6679-7425-40de-944b-e07fc1f9${String(i).padStart(4, "0")}`,
    thread_ts: `17660${String(i).padStart(5, "0")}.123456`,
    requester_uuid: `550e8400-e29b-41d4-a716-44665544${String(i).padStart(4, "0")}`,
    requester_name: ["王小明", "陳小美", "林大華"][i % 3]!,
    avatar_256px_url: `https://cdn.example.com/avatars/256/${i}.png`,
    status_code: (i % 3) + 1,
    mime_type: "text/plain",
    created_at: Date.UTC(2026, 11, 20) - i * 86_400_000,
    subject: ["耳機左耳沒有聲音", "耳機無法配對", "耳機充電盒打不開"][i % 3]!,
  }));

if (import.meta.main) {
  const rows = sampleTickets(12);
  const tool = ticketsSearch(rows);
  const five = rows.slice(0, 5);
  const show = (label: string, text: string) => console.log(`\n== ${label}：約 ${approxTokens(text)} tokens\n${text.length > 700 ? `${text.slice(0, 700)}…` : text}`);
  show("原始 JSON，12 筆", rawResponse(rows));
  show("原始 JSON，5 筆", rawResponse(five));
  show("detailed，5 筆", await tool.run({ query: "耳機", response_format: "detailed" }));
  show("concise，5 筆", await tool.run({ query: "耳機" }));
}
