import { approxTokens } from "../../shared/tokens.ts";
import { STATUS, type RawOrder } from "./exercise.ts";
import { formatField, offsetField } from "./main.ts";

export function formatOrders(rows: RawOrder[], input: unknown, maxTokens = 300): string {
  const detailed = formatField(input) === "detailed";
  const { status } = input as { status?: unknown };
  const labels = Object.values(STATUS);
  if (status !== undefined && !labels.includes(status as string)) {
    throw new Error(`沒有「${status}」這個 status。可用的值：${labels.join("、")}`);
  }

  const found = rows.filter((r) => status === undefined || STATUS[r.status] === status);
  if (found.length === 0) return status ? `沒有「${status}」的訂單。可以拿掉 status，再查一次全部訂單。` : "沒有任何訂單。";
  const offset = offsetField(input, found.length);

  const lines = found.slice(offset).map((r) => {
    const text = `${r.order_no}｜${r.created_at.slice(0, 10)}｜${STATUS[r.status]}｜${r.item}`;
    return detailed ? `${text}｜${r.total_cents / 100} 元｜tracking_id=${r.tracking_id}` : text;
  });
  const render = (count: number) => {
    const next = offset + count;
    const hint = next < found.length ? [`還有 ${found.length - next} 筆沒有列出。可以用 status 篩選，或用 offset=${next} 看後面的訂單。`] : [];
    return [...lines.slice(0, count), ...hint].join("\n");
  };

  // 提示也占 token，所以每次都量整份輸出，放不下就少列一筆
  let count = lines.length;
  while (count > 1 && approxTokens(render(count)) > maxTokens) count--;
  return render(count);
}
