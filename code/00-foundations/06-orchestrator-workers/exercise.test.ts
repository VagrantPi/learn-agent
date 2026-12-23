import assert from "node:assert/strict";
import test from "node:test";
import type { Task } from "./main.ts";

const { missedArticles, runWorkers }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const t = (article: string): Task => ({ article, instruction: "改成 14 天" });

test("1. 找出計畫漏掉的文章", () => {
  const articles = { 退貨: "7 天內可退", 運費: "滿千免運", 問答: "一週內可退", 首頁: "7 天鑑賞期" };
  assert.deepEqual(missedArticles(articles, [t("退貨")], /7 天|一週/), ["問答", "首頁"]);
  assert.deepEqual(missedArticles(articles, [t("退貨"), t("問答"), t("首頁")], /7 天|一週/), []);
});

test("2. pattern 帶 g 旗標時，結果仍然正確", () => {
  assert.deepEqual(missedArticles({ 甲: "7 天", 乙: "7 天", 丙: "7 天" }, [], /7 天/g), ["甲", "乙", "丙"]);
});

test("3. 一個失敗，其他照常完成", async () => {
  const outcome = await runWorkers([t("甲"), t("乙"), t("丙")], async (task) => {
    if (task.article === "乙") throw new Error("逾時");
    return task.article + "完成";
  });
  assert.deepEqual(outcome.done.map((d) => d.result), ["甲完成", "丙完成"]);
  assert.deepEqual(outcome.failed, [{ task: t("乙"), error: "逾時" }]);
});

test("4. 暫時的失敗，重試後成功就算完成", async () => {
  let calls = 0;
  const outcome = await runWorkers([t("甲")], async () => {
    if (++calls === 1) throw new Error("逾時");
    return "好";
  });
  assert.equal(outcome.done.length, 1);
  assert.equal(outcome.failed.length, 0);
});

test("5. 遵守重試上限，並回報最後一次的錯誤", async () => {
  let calls = 0;
  const outcome = await runWorkers([t("甲")], async () => { throw new Error(`第 ${++calls} 次`); }, 3);
  assert.equal(calls, 3);
  assert.equal(outcome.failed[0]?.error, "第 3 次");
});
