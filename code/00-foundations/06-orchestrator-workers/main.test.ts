import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { plan, updateArticles, type Task } from "./main.ts";

const articles = { 退貨: "7 天內可退", 運費: "滿千免運", 問答: "一週內可退" };
const tasks = (...list: Partial<Task>[]) => JSON.stringify({ tasks: list });
const t = (article: string) => ({ article, instruction: "改成 14 天" });

test("任務數量由計畫決定：計畫兩篇，就開兩個 worker", async () => {
  const llm = fakeLlm(tasks(t("退貨"), t("問答")), "14 天內可退", "兩週內可退", "改了兩篇。");
  assert.deepEqual(await updateArticles(llm, "改成 14 天", articles), {
    drafts: { 退貨: "14 天內可退", 問答: "兩週內可退" },
    summary: "改了兩篇。",
  });
  assert.equal(llm.requests.length, 4);
});

test("worker 只拿到自己的文章", async () => {
  const llm = fakeLlm(tasks(t("退貨"), t("問答")), "甲", "乙", "摘要");
  await updateArticles(llm, "改成 14 天", articles);
  const first = String(llm.requests[1]!.messages[0]!.content);
  assert.match(first, /7 天內可退/);
  assert.doesNotMatch(first, /一週內可退/);
});

test("不用改就提早結束", async () => {
  const llm = fakeLlm(tasks());
  assert.deepEqual((await updateArticles(llm, "換 logo", articles)).drafts, {});
  assert.equal(llm.requests.length, 1);
});

test("不合理的計畫，在執行前就擋下", async () => {
  await assert.rejects(plan(fakeLlm(tasks(t("不存在"))), "", articles), /不存在的文章/);
  await assert.rejects(plan(fakeLlm(tasks(t("退貨"), t("退貨"))), "", articles), /分派兩次/);
  await assert.rejects(plan(fakeLlm(tasks({ article: "退貨" })), "", articles), /instruction/);
  await assert.rejects(plan(fakeLlm("{}"), "", articles), /格式錯誤/);
  const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`文${i}`, ""]));
  await assert.rejects(plan(fakeLlm(tasks(...Object.keys(many).map(t))), "", many), /任務過多/);
});
