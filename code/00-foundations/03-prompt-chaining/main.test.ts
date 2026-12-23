import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { delayNotice, outlineProblems } from "./main.ts";

const GOOD = "- 原因：颱風\n- 新到貨日 2026-12-25\n- 補償 100 元";

test("每一步的輸出，就是下一步的輸入", async () => {
  const llm = fakeLlm(GOOD, "中文公告", "English notice");
  assert.deepEqual(await delayNotice(llm, "事實"), { zh: "中文公告", en: "English notice" });
  assert.deepEqual(llm.requests.map((r) => r.messages[0]!.content), ["事實", GOOD, "中文公告"]);
});

test("gate 擋下不合格的大綱，並把問題告訴模型重試", async () => {
  const llm = fakeLlm("- 原因：颱風\n- 新到貨日 2026-12-25", GOOD, "中文", "English");
  await delayNotice(llm, "事實");
  assert.match(String(llm.requests[1]!.messages[0]!.content), /缺少「補償」/);
});

test("重試用完就停止，不讓壞資料流到下一步", async () => {
  const llm = fakeLlm("不合格", "還是不合格", "不該走到這裡");
  await assert.rejects(delayNotice(llm, "事實"), /未通過檢查/);
  assert.equal(llm.requests.length, 2);
});

test("一次回報所有問題", () => {
  assert.equal(outlineProblems("").length, 4);
  assert.equal(outlineProblems(`${GOOD}\n- 四\n- 五\n- 六`).length, 1);
});
