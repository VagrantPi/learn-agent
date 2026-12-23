import assert from "node:assert/strict";
import test from "node:test";
import { codeTools, directTools, requestTokens, runCode, runDirect, runWithCode, sampleCatalog, sampleRows } from "./main.ts";

const total = (run: { requests: Parameters<typeof requestTokens>[0][] }) => run.requests.reduce((sum, r) => sum + requestTokens(r), 0);

test("兩種做法標記的客戶完全相同", async () => {
  const [direct, code] = [await runDirect(), await runWithCode()];
  assert.equal(direct.tags.length, 5);
  assert.deepEqual(code.tags, direct.tags);
});

test("寫程式時，資料列不會進入模型的 context", async () => {
  assert.match(JSON.stringify((await runDirect()).requests), /user0@example\.com/);
  const { requests } = await runWithCode();
  assert.doesNotMatch(JSON.stringify(requests), /@example\.com/);
  assert.match(JSON.stringify(requests.at(-1)), /已標記 5 位/);
});

test("只載入讀過的工具定義，沒用到的不進 context", async () => {
  const { requests } = await runWithCode();
  assert.match(JSON.stringify(requests.at(-1)), /替一位客戶加上標籤/);
  assert.doesNotMatch(JSON.stringify(requests), /建立新的潛在客戶/);
});

test("總量少一個數量級，工具越多差距越大", async () => {
  assert.ok(total(await runWithCode()) < total(await runDirect()) / 10);
  const catalog = sampleCatalog([], []);
  assert.equal(directTools(catalog).length, 20);
  assert.equal(codeTools(catalog).length, 3);
});

test("程式只回傳 console.log 的內容，錯誤也會交回給模型", async () => {
  assert.equal(await runCode(`console.log("甲", { a: 1 }); return "看不到";`, {}), '甲 {"a":1}');
  assert.match(await runCode("const x = 1;", {}), /沒有輸出/);
  await assert.rejects(runCode(`throw new Error("壞了")`, {}), /壞了/);
  await assert.rejects(runCode("while (true) {}", {}), /timed out/);
});

test("大量資料時，直接呼叫會變長，寫程式不會", async () => {
  const small = total(await runWithCode(sampleRows(40)));
  const large = total(await runWithCode(sampleRows(41)));
  assert.equal(small, large);
  assert.ok(total(await runDirect(sampleRows(41))) > total(await runDirect(sampleRows(40))));
});
