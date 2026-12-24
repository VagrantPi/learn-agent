import assert from "node:assert/strict";
import test from "node:test";
import { compare, firstSession, injected, lookup, noteWrite, TranscriptLog, type Note } from "./main.ts";

test("transcript 只能新增，編號依 session 各自計算，內容改不動", () => {
  const log = new TranscriptLog();
  assert.deepEqual([log.append("s1", "user", "a"), log.append("s2", "user", "b"), log.append("s1", "user", "c")], ["s1#1", "s2#1", "s1#2"]);
  assert.throws(() => { log.get("s1#1")!.text = "改寫"; }, TypeError);
  log.list().pop();
  assert.equal(log.list().length, 3);
});

test("沒有記憶會重犯同樣的錯；分層記憶答對，而且比整包歷史小很多", async () => {
  const { results } = await compare();
  assert.match(results["沒有記憶"]!.answer, /1,200,000/);
  assert.match(results["整包歷史"]!.answer, /9,000 元/);
  assert.match(results["分層記憶"]!.answer, /9,000 元/);
  assert.ok(results["分層記憶"]!.firstRequest * 4 < results["整包歷史"]!.firstRequest);
});

test("筆記的來源必須存在", async () => {
  const notes: Note[] = [];
  const tool = noteWrite(firstSession(), notes);
  assert.throws(() => tool.run({ text: "營收含稅", source: "s9#1" }), /沒有 s9#1/);
  assert.deepEqual(notes, []);
});

test("放不下的筆記要說出來", async () => {
  const { notes } = await compare();
  assert.doesNotMatch(injected(notes, 200), /另有/);
  assert.match(injected(notes, 30), /另有 1 條/);
});

test("筆記沒記的細節，可以從 transcript 找回來", async () => {
  const { log, notes } = await compare();
  const { llm, text } = await lookup(log, notes);
  assert.match(JSON.stringify(llm.requests[1]!.messages), /s1#6/);
  assert.match(text, /12\/2/);
});
