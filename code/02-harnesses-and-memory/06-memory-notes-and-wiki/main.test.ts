import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { current, demo, extract, keywordSearch, lint, transcripts, type Note } from "./main.ts";

test("新事實取代舊事實：只有一條有效，舊的仍然查得到", async () => {
  const { notes } = await demo();
  const refunds = notes.filter((n) => n.topic === "退款資料");
  assert.deepEqual(refunds.map((n) => [n.id, n.supersededBy]), [["n2", "n5"], ["n5", undefined]]);
  assert.equal(current(notes).length, 4);
});

test("整理下一段對話時，會看到已有的主題", async () => {
  const { extractor } = await demo();
  assert.match(String(extractor.requests[1]!.messages[0]!.content), /<existing>[^]*退款資料[^]*<\/existing>/);
});

test("有一個來源不存在，整批筆記都不寫入", async () => {
  const notes: Note[] = [];
  const llm = fakeLlm(JSON.stringify({ notes: [{ topic: "a", text: "a", source: "s1#1" }, { topic: "b", text: "b", source: "s8#1" }] }));
  await assert.rejects(extract(llm, transcripts(), "s1", notes), /s8#1/);
  assert.deepEqual(notes, []);
});

test("第一輪有斷掉的連結，第二輪補上", async () => {
  const { log, first, wiki } = await demo();
  assert.deepEqual(lint(first, log), ["營收 連到不存在的頁面 退款"]);
  assert.deepEqual(lint(wiki, log), []);
  assert.deepEqual(lint({ index: "", 孤兒: "主張（s7#7）" }, log), ["孤兒 引用不存在的來源 s7#7", "從 index 走不到 孤兒"]);
});

test("沿著連結讀到三頁，才答得完整", async () => {
  const { answer, reader } = await demo();
  assert.equal(reader.requests.length, 4);
  assert.match(answer, /refunds/);
  assert.match(answer, /關帳/);
});

test("關鍵字搜尋找不到同義詞", async () => {
  const { notes } = await demo();
  assert.deepEqual(keywordSearch(notes, "銷售額"), []);
  assert.equal(keywordSearch(notes, "營收").length, 1);
});
