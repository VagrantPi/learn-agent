import assert from "node:assert/strict";
import test from "node:test";
import type { Answer, KeyParts, Outcome } from "./exercise.ts";

const { cacheKey, createCache, uxFlags }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const parts = (change: Partial<KeyParts> = {}): KeyParts => ({ tenantId: "shop-a", model: "m1", promptVersion: "v1", input: "可以退貨嗎？", ...change });
const say = (text: string): Answer => ({ text, sources: ["doc"] });
const throws = (fn: () => unknown, name: string) => assert.throws(fn, (e: Error) => e.message !== "TODO", `沒有擋下：${name}`);

test("1. 任何一個欄位不同，key 就不同", () => {
  const key = cacheKey(parts());
  assert.equal(cacheKey(parts()), key);
  assert.notEqual(cacheKey(parts({ tenantId: "shop-b" })), key, "不同租戶不可以共用");
  assert.notEqual(cacheKey(parts({ model: "m2" })), key, "換了模型要重新回答");
  assert.notEqual(cacheKey(parts({ promptVersion: "v2" })), key, "換了 prompt 要重新回答");
  assert.notEqual(cacheKey(parts({ input: "可以換貨嗎？" })), key);
  for (const sep of ["", "|", ":", "-", "/", ",", "_", " ", "\n", "\"", "\",\"", "\u0000"]) {
    assert.notEqual(cacheKey(parts({ tenantId: `a${sep}b`, model: "c" })), cacheKey(parts({ tenantId: "a", model: `b${sep}c` })), `欄位黏在一起：分隔符號 ${JSON.stringify(sep)}`);
  }
});

test("2. 只整理空白，缺欄位就報錯", () => {
  assert.equal(cacheKey(parts({ input: "  where   is\n my order " })), cacheKey(parts({ input: "where is my order" })));
  assert.notEqual(cacheKey(parts({ input: "訂單 1042" })), cacheKey(parts({ input: "訂單 1043" })), "數字不同就是不同的問題");
  assert.notEqual(cacheKey(parts({ input: "code A1" })), cacheKey(parts({ input: "code a1" })), "大小寫可能有意義");
  assert.notEqual(cacheKey(parts({ input: "到了。" })), cacheKey(parts({ input: "到了？" })), "標點可能有意義");
  assert.notEqual(cacheKey(parts({ input: "a b" })), cacheKey(parts({ input: "ab" })), "空白不可以整個拿掉");
  assert.notEqual(cacheKey(parts({ tenantId: "Shop-a" })), cacheKey(parts()), "租戶要原樣使用");
  for (const field of ["tenantId", "model", "promptVersion", "input"] as const) for (const empty of ["", "  "]) throws(() => cacheKey(parts({ [field]: empty })), `${field} 是空的`);
});

test("3. 剛好滿 TTL 就過期，讀取不會延長", () => {
  const cache = createCache({ ttlMs: 100, maxEntries: 5 });
  assert.equal(cache.get("k", 0), null);
  cache.set("k", say("一"), 0);
  assert.equal(cache.get("k", 99)?.text, "一");
  assert.equal(cache.get("k", 100), null, "剛好滿 ttlMs 就算過期，之前讀過也不延長");
  cache.set("k", say("一"), 200);
  cache.set("k", say("二"), 250);
  assert.equal(cache.get("k", 349)?.text, "二", "重新 set 要從新的時間開始算");
  assert.equal(cache.get("k", 350), null);
  for (const bad of [0, -1, 1.5, NaN, Infinity]) {
    throws(() => createCache({ ttlMs: bad, maxEntries: 1 }), `ttlMs = ${bad}`);
    throws(() => createCache({ ttlMs: 1, maxEntries: bad }), `maxEntries = ${bad}`);
  }
});

test("4. 滿了先清過期的，再淘汰最久沒用的", () => {
  const lru = createCache({ ttlMs: 1000, maxEntries: 2 });
  lru.set("a", say("a"), 0);
  lru.set("b", say("b"), 1);
  lru.get("a", 2);
  lru.set("c", say("c"), 3);
  assert.deepEqual([lru.get("a", 4)?.text, lru.get("b", 4), lru.get("c", 4)?.text], ["a", null, "c"], "a 剛被讀過，該淘汰的是 b");

  const update = createCache({ ttlMs: 1000, maxEntries: 2 });
  update.set("a", say("a"), 0);
  update.set("b", say("b"), 1);
  update.set("a", say("a2"), 2);
  assert.deepEqual([update.get("a", 3)?.text, update.get("b", 3)?.text], ["a2", "b"], "更新舊的 key，不可以淘汰別人");
  const newest = createCache({ ttlMs: 1000, maxEntries: 2 });
  newest.set("a", say("a"), 0);
  newest.set("b", say("b"), 1);
  newest.set("b", say("b2"), 2);
  assert.deepEqual([newest.get("a", 3)?.text, newest.get("b", 3)?.text], ["a", "b2"], "更新已經存在的 key，不可以淘汰別人");
  update.get("a", 4);
  update.set("b", say("b2"), 5);
  update.set("c", say("c"), 6);
  assert.deepEqual([update.get("a", 7), update.get("b", 7)?.text], [null, "b2"], "set 也算使用");

  const stale = createCache({ ttlMs: 100, maxEntries: 2 });
  stale.set("old", say("old"), 0);
  stale.set("live", say("live"), 50);
  stale.set("old", say("old"), 60);
  stale.set("x", say("x"), 155); // live 過期，old 還有效
  assert.deepEqual([stale.get("old", 156)?.text, stale.get("x", 156)?.text], ["old", "x"]);

  const recent = createCache({ ttlMs: 100, maxEntries: 2 });
  recent.set("early", say("early"), 0);
  recent.set("late", say("late"), 50);
  recent.get("early", 90); // early 比較晚被使用，但先過期
  recent.set("x", say("x"), 100);
  assert.deepEqual([recent.get("late", 101)?.text, recent.get("early", 101)], ["late", null], "先清過期的 early，不要淘汰還有效的 late");
});

test("5. 外面怎麼改，都不影響快取", () => {
  const cache = createCache({ ttlMs: 100, maxEntries: 2 });
  const mine = say("原本");
  cache.set("k", mine, 0);
  mine.text = "被改了";
  mine.sources.push("假的");
  assert.deepEqual(cache.get("k", 1), say("原本"), "存進去時要複製");
  const got = cache.get("k", 1)!;
  got.sources.push("假的");
  assert.deepEqual(cache.get("k", 1), say("原本"), "拿出來時也要複製，包含裡面的陣列");
  const other = createCache({ ttlMs: 100, maxEntries: 2 });
  assert.equal(other.get("k", 1), null, "兩個快取不可以共用資料");
});

test("6. 畫面提示：高風險一定要確認", () => {
  const outcome = (change: Partial<Outcome> = {}): Outcome => ({ status: "ok", sources: ["doc"], action: null, fromCache: false, ...change });
  const refund = { name: "refund", risk: "high" } as const;
  assert.deepEqual(uxFlags(outcome()), ["ai_disclaimer", "show_sources"]);
  assert.deepEqual(uxFlags(outcome({ sources: [], fromCache: true })), ["ai_disclaimer", "no_source_warning", "show_cached_time"]);
  assert.deepEqual(uxFlags(outcome({ action: refund })), ["ai_disclaimer", "show_sources", "require_confirmation"], "有來源也不能省略確認");
  assert.deepEqual(uxFlags(outcome({ sources: [], action: refund })), ["ai_disclaimer", "no_source_warning", "require_confirmation"]);
  assert.deepEqual(uxFlags(outcome({ action: { name: "查物流", risk: "low" } })), ["ai_disclaimer", "show_sources"]);
  assert.deepEqual(uxFlags(outcome({ action: { name: "?", risk: "critical" as "high" } })), ["ai_disclaimer", "show_sources", "require_confirmation"], "看不懂的 risk 當成高風險");
  assert.deepEqual(uxFlags(outcome({ status: "error", action: refund, fromCache: true })), ["show_fallback", "offer_human"], "出錯時不執行任何操作");
  throws(() => uxFlags(outcome({ action: refund, fromCache: true })), "從快取重播操作");
  throws(() => uxFlags(outcome({ action: { name: "查物流", risk: "low" }, fromCache: true })), "從快取重播低風險操作");
});
