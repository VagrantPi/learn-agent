import assert from "node:assert/strict";
import test from "node:test";
import { approxTokens } from "../../shared/tokens.ts";
import { rawResponse, sampleTickets, ticketsSearch } from "./main.ts";

const rows = sampleTickets(12);
const run = async (input: object) => ticketsSearch(rows).run({ query: "耳機", ...input });

test("同樣 5 筆：concise 比 detailed 短，detailed 又比原始 JSON 短", async () => {
  const [raw, detailed, concise] = [rawResponse(rows.slice(0, 5)), await run({ response_format: "detailed" }), await run({})].map(approxTokens);
  assert.ok(concise! < detailed!);
  assert.ok(detailed! < raw! / 2);
});

test("只有 detailed 附上後續呼叫要用的 thread_id，兩種格式都沒有內部欄位", async () => {
  assert.doesNotMatch(await run({}), /thread_id/);
  assert.match(await run({ response_format: "detailed" }), /thread_id=1766000000\.123456/);
  assert.doesNotMatch(await run({ response_format: "detailed" }), /7c9e6679|550e8400|256|text\/plain/);
});

test("照著提示翻頁，每一筆都看得到，而且不重複", async () => {
  const seen: string[] = [];
  let offset: string | undefined = "0";
  while (offset) {
    const text: string = await run({ response_format: "detailed", offset: Number(offset) });
    seen.push(...[...text.matchAll(/thread_id=(\S+)/g)].map((m) => m[1]!));
    offset = text.match(/offset=(\d+)/)?.[1];
  }
  assert.deepEqual(seen, rows.map((r) => r.thread_ts));
});

test("參數錯誤時，說出可用的值", async () => {
  await assert.rejects(async () => run({ response_format: "full" }), /concise、detailed/);
  await assert.rejects(async () => run({ offset: 99 }), /0 到 11/);
  assert.match(await run({ query: "冰箱" }), /換短一點的關鍵字/);
});
