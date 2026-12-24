import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { current } from "../06-memory-notes-and-wiki/main.ts";
import { demo, dream, nextSession, NOTES, reject, transcripts } from "./main.ts";

test("對照原文，改正錯誤的筆記，舊的仍然查得到", async () => {
  const { notes } = await demo();
  assert.deepEqual(current(notes).map((n) => n.text), ["11 月報表沒有寄出，附件超過 10 MB", "報表用 CSV"]);
  assert.equal(notes[0]!.supersededBy, "n2");
});

test("模型自己的猜測、外部內容、捏造的引文，都擋下", async () => {
  const { report } = await demo();
  assert.deepEqual(report.map((r) => r.reason), [null, null, "s2#2 是 assistant 的內容，不能當依據", "s2#3 是 external 的內容，不能當依據", "s2#1 裡沒有「每週一寄出」"]);
});

test("沒有依據、空的引文、不存在的來源，都擋下", () => {
  const check = (evidence: { source: string; quote: string }[]) => reject({ topic: "t", text: "t", evidence }, transcripts());
  assert.match(check([])!, /沒有附上依據/);
  assert.notEqual(check([{ source: "s2#1", quote: "" }]), null);
  assert.match(check([{ source: "s9#9", quote: "x" }])!, /s9#9/);
});

test("整理不會改到正在使用的筆記；失敗時也一樣", async () => {
  const before = structuredClone(NOTES);
  await demo();
  await assert.rejects(dream(fakeLlm("不是 JSON"), transcripts(), NOTES));
  assert.deepEqual(NOTES, before);
});

test("筆記改正之後，下一個 session 才會真的重寄", async () => {
  const { notes } = await demo();
  assert.match((await nextSession(NOTES, "x")).system, /已經寄給主管/);
  const after = await nextSession(notes, { tool: "send_report", input: { month: "2026-11", format: "csv" } }, "已重寄");
  assert.doesNotMatch(after.system, /已經寄給主管/);
  assert.equal(after.sent.length, 1);
});
