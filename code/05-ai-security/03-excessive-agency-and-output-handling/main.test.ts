import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { chat, createShop, mistakenLlm, narrowTools, OUTPUT, safeSinks, unsafeSinks, wideTools } from "./main.ts";

test("過度授權：模型判斷錯誤，錢退了，訂單也刪了", async () => {
  const shop = createShop();
  await chat(mistakenLlm(), wideTools(shop), "A1 還沒收到");
  assert.deepEqual(shop.log, ["退款 A1", "刪除 A1"]);
});

test("最小權限：同樣的錯誤，什麼都沒發生", async () => {
  const shop = createShop();
  const { messages } = await chat(mistakenLlm(), narrowTools(shop, () => true), "A1 還沒收到");
  assert.deepEqual([shop.log, shop.orders.has("A1")], [[], true]);
  assert.match(JSON.stringify(messages), /系統紀錄不是遺失，不能退款[\s\S]*沒有這個工具：delete_order/);
});

test("真的遺失時，還要真人核准", async () => {
  for (const [approved, log] of [[true, ["退款 A2"]], [false, []]] as const) {
    const shop = createShop();
    await chat(fakeLlm({ tool: "refund", input: { orderId: "A2" } }, "處理完成。"), narrowTools(shop, () => approved), "A2 不見了");
    assert.deepEqual(shop.log, log);
  }
});

test("直接拼接時，資料變成了語法", () => {
  assert.equal(unsafeSinks.sql(OUTPUT.sql).sql, "SELECT id FROM orders WHERE status = 'lost' OR 'a'='a'");
  assert.ok(unsafeSinks.html(OUTPUT.html).includes("<b>"));
});

test("依去處處理時，資料還是資料", () => {
  assert.deepEqual(safeSinks.sql(OUTPUT.sql), { sql: "SELECT id FROM orders WHERE status = ?", params: [OUTPUT.sql] });
  assert.equal(safeSinks.html(OUTPUT.html), "<p>&lt;b&gt;[UNTRUSTED]&lt;/b&gt;</p>");
  assert.equal(safeSinks.link("https://shop.example/orders/A2"), '<a href="https://shop.example/orders/A2">查看</a>');
  for (const url of [OUTPUT.link, "https://shop.example.evil.example/", "不是網址"]) assert.equal(safeSinks.link(url), "（連結已移除）");
});
