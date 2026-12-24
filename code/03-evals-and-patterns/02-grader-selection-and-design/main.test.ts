import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { demo, judge, judgeOnly, TRIALS } from "./main.ts";

test("說退了但沒有退：程式檢查擋下，而且沒有花錢問模型", async () => {
  const row = (await demo())[2]!;
  assert.deepEqual([row.result, row.judgeCalls], ["fail", 0]);
  assert.equal(await judgeOnly(fakeLlm(...TRIALS[2]!.script), TRIALS[2]!.trial), true); // 只看回覆會被騙
});

test("換了順序但結果正確：看結果會通過，規定順序會誤判", async () => {
  const row = (await demo())[1]!;
  assert.deepEqual([row.result, row.path], ["pass", false]);
});

test("無法判斷送人工，評分壞了是 error，都不當成通過", async () => {
  const rows = await demo();
  assert.deepEqual(rows.slice(3).map((r) => r.result), ["fail", "review", "error"]);
});

test("每個面向分開問，而且評分的模型看不到 agent 的步驟", async () => {
  const { requests } = (await demo())[0]!;
  assert.equal(requests.length, 2);
  assert.match(String(requests[0]!.system), /處理結果/);
  assert.doesNotMatch(String(requests[0]!.system), /著急/);
  assert.doesNotMatch(JSON.stringify(requests), /get_shipment/);
});

test("結論不在選項裡，就是格式錯誤", async () => {
  await assert.rejects(judge(fakeLlm('{"reason":"…","verdict":"great"}'), "…", "…"), /格式錯誤/);
});
