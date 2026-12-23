import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { contextTokens, isolated, logsRead, notesAppend, readNotes, researchTool, singleWindow } from "./main.ts";

const NOISE = /request handled/;
const text = (value: unknown) => JSON.stringify(value);

test("搜尋的原始紀錄只出現在 sub-agent，主 agent 只看到摘要", async () => {
  const { lead, sub } = await isolated();
  assert.match(text(sub), NOISE);
  assert.doesNotMatch(text(lead), NOISE);
  assert.match(text(lead.at(-1)), /連線池太小/);
});

test("sub-agent 從乾淨的 context 開始：只有問題，看不到主 agent 的對話", async () => {
  const { sub } = await isolated();
  assert.equal(sub[0]!.messages.length, 1);
  assert.doesNotMatch(text(sub[0]), /notes|你負責找出事故原因/);
});

test("reset 後只有一則訊息，但筆記帶回了結論與待辦", async () => {
  const { resumed } = await isolated();
  assert.equal(resumed[0]!.messages.length, 1);
  assert.match(String(resumed[0]!.system), /\[完成\] 原因是連線池太小[\s\S]*\[待辦\] 提出修正方案/);
});

test("主 agent 的 context 比單一視窗小得多，但全部加起來沒有變少", async () => {
  const single = (await singleWindow()).map(contextTokens);
  const { lead, sub } = await isolated();
  const sum = (sizes: number[]) => sizes.reduce((a, b) => a + b, 0);
  assert.ok(Math.max(...lead.map(contextTokens)) < Math.max(...single) / 4);
  assert.ok(sum([...lead, ...sub].map(contextTokens)) > sum(single));
});

test("調查沒有結論時，主 agent 會收到錯誤，而不是半成品", async () => {
  const endless = fakeLlm(...Array.from({ length: 10 }, () => ({ tool: "logs_read", input: { path: "logs/db.log" } })));
  await assert.rejects(async () => researchTool(endless, [logsRead]).run({ question: "原因？" }), /縮小/);
});

test("筆記逐行累加", async () => {
  const disk = new Map<string, string>();
  await notesAppend(disk).run({ line: "甲" });
  await notesAppend(disk).run({ line: "乙" });
  assert.equal(readNotes(disk), "- 甲\n- 乙");
});
