import assert from "node:assert/strict";
import test from "node:test";
import { queryOrdersBefore, searchMyOrders, type Order } from "./main.ts";

const order = (n: number, customerId = "me", status = "已送達"): Order =>
  ({ id: `A${n}`, customerId, date: `2026-12-${String(n).padStart(2, "0")}`, status, total: 100, item: "耳機" });

test("只看得到自己的訂單，模型填什麼都一樣", async () => {
  const tool = searchMyOrders([order(1), order(2, "別人")], "me");
  const result = await tool.run({ customer_id: "別人", user: "別人" });
  assert.match(result, /A1/);
  assert.doesNotMatch(result, /A2/);
  assert.match(await queryOrdersBefore([order(2, "別人")]).run({ user: "別人" }), /A2/, "改良前擋不住");
});

test("由新到舊最多 5 筆，並說明還有多少沒列出", async () => {
  const lines = (await searchMyOrders([1, 2, 3, 4, 5, 6, 7].map((n) => order(n)), "me").run({})).split("\n");
  assert.equal(lines.length, 6);
  assert.match(lines[0]!, /^A7/);
  assert.match(lines[5]!, /還有 2 筆/);
});

test("不回傳內部欄位", async () => {
  assert.doesNotMatch(await searchMyOrders([order(1, "c-77f3")], "c-77f3").run({}), /c-77f3/);
});

test("錯誤訊息說得出該怎麼改", async () => {
  const tool = searchMyOrders([order(1)], "me");
  await assert.rejects(async () => tool.run({ status: "寄送中" }), /可用的狀態：處理中、運送中/);
  assert.match(await tool.run({ status: "已退款" }), /再查一次全部訂單/);
});
