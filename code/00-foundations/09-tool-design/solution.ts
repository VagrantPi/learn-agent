import type { AgentTool } from "../08-agent-loop/main.ts";
import { stringField } from "../../shared/tools.ts";
import { SLOTS, type Book } from "./exercise.ts";

function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text); // 02-30 會被換算成 03-02
}

export function redeliveryTool(today: string, book: Book): AgentTool {
  return {
    spec: {
      name: "schedule_redelivery",
      description:
        "為配送失敗的訂單預約重新配送。客人已經明確說出日期與時段後才使用，否則先詢問客人，不要自行猜測。" +
        "最快可約明天。它不會更改收件地址，也不能用於已遺失的包裹。",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          order_id: { type: "string", description: "訂單編號，例如 1042" },
          date: { type: "string", description: "配送日，格式 YYYY-MM-DD，例如 2026-12-25。必須在今天之後。" },
          time_slot: { type: "string", enum: SLOTS, description: "配送時段" },
        },
        required: ["order_id", "date", "time_slot"],
        additionalProperties: false,
      },
    },
    run: (input) => {
      const id = stringField(input, "order_id");
      const date = stringField(input, "date");
      const slot = stringField(input, "time_slot");
      if (!isRealDate(date)) throw new Error(`「${date}」不是有效日期。請用 YYYY-MM-DD，例如 2026-12-25`);
      if (date <= today) throw new Error(`今天是 ${today}，配送日必須在今天之後，收到的是 ${date}`);
      if (!SLOTS.includes(slot)) throw new Error(`沒有「${slot}」時段。可用時段：${SLOTS.join("、")}`);
      book(id, date, slot);
      return `已預約訂單 ${id} 於 ${date} ${slot}重新配送`;
    },
  };
}
