import assert from "node:assert/strict";
import test from "node:test";
import { approxTokens } from "../../shared/tokens.ts";
import type { RawOrder } from "./exercise.ts";

const { formatOrders }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const statuses = ["processing", "shipping", "delivered"] as const;
const rows: RawOrder[] = Array.from({ length: 40 }, (_, i) => ({
  uuid: `f47ac10b-58cc-4372-a567-${String(i).padStart(12, "0")}`,
  order_no: String(1099 - i),
  tracking_id: `TW${String(i).padStart(4, "0")}`,
  created_at: new Date(Date.UTC(2026, 11, 20, 3, 12, 45, 123) - i * 86_400_000).toISOString(),
  status: statuses[i % 3]!,
  item: "商品".repeat((i % 4) + 1),
  total_cents: 128000 + i * 100,
  warehouse_code: "WH-TPE-03",
}));
const orderLines = (text: string) => text.split("\n").filter((l) => /10[6-9]\d/.test(l) && /202\d-\d\d-\d\d/.test(l));

test("1. concise 有關鍵欄位，沒有內部欄位，也沒有 tracking_id", () => {
  const text = formatOrders(rows.slice(0, 2), {});
  for (const part of ["1099", "2026-12-20", "處理中", "商品", "1098", "運送中"]) assert.ok(text.includes(part), `少了 ${part}`);
  assert.doesNotMatch(text, /f47ac10b|WH-TPE|T03:12|processing|tracking_id|TW0/);
});

test("2. detailed 多了金額與 tracking_id，仍然沒有內部欄位，而且比原始 JSON 短一半以上", () => {
  const text = formatOrders(rows.slice(0, 2), { response_format: "detailed" });
  assert.match(text, /1280/);
  assert.match(text, /tracking_id=TW0000/);
  assert.doesNotMatch(text, /f47ac10b|WH-TPE/);
  assert.ok(approxTokens(formatOrders(rows.slice(0, 2), {})) < approxTokens(text));
  assert.ok(approxTokens(text) < approxTokens(JSON.stringify(rows.slice(0, 2))) / 2);
});

test("3. 不超過上限，提示說得出還有幾筆和下一步", () => {
  for (const maxTokens of [120, 200, 300]) {
    for (const response_format of ["concise", "detailed"]) {
      const text = formatOrders(rows, { response_format }, maxTokens);
      const shown = orderLines(text).length;
      assert.ok(approxTokens(text) <= maxTokens, `${response_format} 用了 ${approxTokens(text)}，上限 ${maxTokens}`);
      assert.ok(shown >= 1);
      const hint = text.split("\n").at(-1)!;
      assert.match(hint, new RegExp(`${rows.length - shown} 筆`));
      assert.match(hint, /status/);
      assert.match(hint, new RegExp(`offset=${shown}\\b`));
    }
  }
  assert.doesNotMatch(formatOrders(rows.slice(0, 2), {}), /offset=/, "全部列完就不需要提示");
});

test("4. 照提示一路翻頁，不漏也不重複，上限再小也會前進", () => {
  for (const maxTokens of [150, 1]) {
    const seen: string[] = [];
    let offset: number | undefined = 0;
    for (let i = 0; offset !== undefined && i <= rows.length; i++) {
      const text = formatOrders(rows, { response_format: "detailed", offset }, maxTokens);
      seen.push(...[...text.matchAll(/tracking_id=(TW\d+)/g)].map((m) => m[1]!));
      const next = text.match(/offset=(\d+)/)?.[1];
      offset = next === undefined ? undefined : Number(next);
    }
    assert.deepEqual(seen, rows.map((r) => r.tracking_id));
  }
});

test("5. 錯誤訊息與空結果，都說得出下一步", () => {
  assert.throws(() => formatOrders(rows, { response_format: "full" }), /(?=.*concise)(?=.*detailed)/);
  assert.throws(() => formatOrders(rows, { status: "寄送中" }), /(?=.*處理中)(?=.*運送中)(?=.*已送達)/);
  for (const offset of [-1, 1.5, 13, "3"]) assert.throws(() => formatOrders(rows, { status: "運送中", offset }), /13/);
  assert.equal(orderLines(formatOrders(rows, { status: "運送中" }, 2000)).length, 13);
  assert.match(formatOrders(rows.slice(0, 1), { status: "已送達" }), /status/);
});
