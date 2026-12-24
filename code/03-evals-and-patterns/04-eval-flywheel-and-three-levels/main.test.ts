import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { demo, judge, level1, level3, VERSIONS } from "./main.ts";

test("v2 洩漏內部編號：第一層擋下，沒有花錢問模型", async () => {
  const row = (await demo())[0]!;
  assert.deepEqual(row.problems, ["找到一筆：沒有洩漏內部編號"]);
  assert.deepEqual([row.result, row.judgeCalls], ["第一層擋下", 0]);
});

test("v3 總分和目前版本一樣，但有一題退步", async () => {
  const row = (await demo())[1]!;
  assert.deepEqual([row.passed, row.regressed, row.result], [3, ["找不到"], "第二層擋下"]);
});

test("v4 離線全過，上線後轉真人變多，所以回滾；v5 才上線", async () => {
  const [, , v4, v5] = await demo();
  assert.deepEqual([v4!.passed, v4!.result], [4, "第三層：回滾"]);
  assert.deepEqual([v5!.passed, v5!.result], [4, "第三層：上線"]);
});

test("退款沒有訂單編號、動作不在清單，都過不了硬性檢查", () => {
  const outputs = structuredClone(VERSIONS[3]!.outputs);
  outputs["要求退款"]!.orderId = null;
  outputs["找不到"]!.action = "delete";
  assert.deepEqual(level1(outputs).problems, ["找不到：動作在清單內", "要求退款：退款要有訂單編號"]);
});

test("解決率沒有變好，也不上線；評分格式錯誤要報錯", async () => {
  const same = { users: 100, resolved: 60, escalated: 10 };
  assert.equal(level3(same, same), "回滾");
  await assert.rejects(judge(fakeLlm('{"critique":"…","verdict":"8 分"}'), "…", VERSIONS[3]!.outputs["找不到"]!), /格式錯誤/);
});
