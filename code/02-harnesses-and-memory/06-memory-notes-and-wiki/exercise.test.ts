import assert from "node:assert/strict";
import test from "node:test";
import type { NoteInput } from "./exercise.ts";

const { createNotes }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const SOURCES = ["s1#1", "s1#2", "s2#1"];
const store = () => createNotes((id) => SOURCES.includes(id));
const input = (topic: string, text = "內容", sources = ["s1#1"]): NoteInput => ({ topic, text, sources });
const INVALID: [string, NoteInput][] = [
  ["topic 空白", input(" ")],
  ["text 空白", input("新主題", " ")],
  ["沒有來源", input("新主題", "內容", [])],
  ["來源不存在", input("新主題", "內容", ["s9#9"])],
  ["其中一個來源不存在", input("新主題", "內容", ["s1#1", "s9#9"])],
];
const ANY = { limit: 100, maxTokens: 10_000 };

test("1. 新增：每條都要有存在的來源", () => {
  const notes = store();
  assert.deepEqual(notes.add(input("單位", "單位是分", ["s1#1", "s2#1"])), { id: "n1", topic: "單位", text: "單位是分", sources: ["s1#1", "s2#1"], status: "active", supersededBy: null });
  for (const [name, bad] of INVALID) assert.throws(() => notes.add(bad), Error, `沒有擋下：${name}`);
  assert.equal(notes.add(input("退款")).id, "n2", "失敗的新增不可以用掉編號");
});

test("2. 同一個主題，不能有兩個目前的答案", () => {
  const notes = store();
  notes.add(input("Refund"));
  for (const topic of ["Refund", " refund ", "REFUND"]) assert.throws(() => notes.add(input(topic, "新的答案")), /n1/, `「${topic}」是同一個主題，訊息要寫出 n1`);
  assert.equal(notes.history("refund").length, 1);
});

test("3. 取代：舊的留著，並指向新的", () => {
  const notes = store();
  notes.add(input("退款", "看 status"));
  notes.add(input("單位"));
  notes.supersede("n1", input("退款", "看 refunds 表", ["s2#1"]));
  notes.supersede("n3", input(" 退款", "看 v2 表", ["s2#1"]));
  assert.deepEqual(notes.history("退款").map((n) => [n.id, n.status, n.supersededBy, n.text]), [
    ["n1", "superseded", "n3", "看 status"],
    ["n3", "superseded", "n4", "看 refunds 表"],
    ["n4", "active", null, "看 v2 表"],
  ]);
  assert.throws(() => notes.supersede("n1", input("退款")), Error, "已經被取代的，不能再取代一次");
  assert.throws(() => notes.supersede("n2", input("退款")), Error, "主題不同，不能取代");
  assert.throws(() => notes.supersede("n9", input("退款")), Error, "沒有這一條");
  assert.throws(() => notes.add(input("退款")), /n4/);
  assert.deepEqual(notes.history("沒有的主題"), []);
});

test("4. 取代失敗時，舊的仍然有效", () => {
  const notes = store();
  notes.add(input("新主題", "原本的答案"));
  for (const [name, bad] of INVALID) assert.throws(() => notes.supersede("n1", bad), Error, `沒有擋下：${name}`);
  assert.deepEqual(notes.history("新主題").map((n) => [n.id, n.status, n.supersededBy]), [["n1", "active", null]], "失敗後不可以留下一半的改變");
  assert.equal(notes.supersede("n1", input("新主題", "新的答案")).id, "n2");
});

test("5. 搜尋：只找有效的，新的在前，遵守數量與 token 上限", () => {
  const notes = store();
  for (let i = 1; i <= 11; i++) notes.add(input(`Topic ${i}`, "十個中文字的一段內容"));
  notes.supersede("n11", input("Topic 11", "換了說法"));
  const ids = (query: string, options = {}) => { const r = notes.search(query, { ...ANY, ...options }); return [r.notes.map((n) => n.id), r.more]; };
  assert.deepEqual(ids("內容"), [["n10", "n9", "n8", "n7", "n6", "n5", "n4", "n3", "n2", "n1"], 0], "不含被取代的 n11，而且 n10 比 n9 新");
  assert.deepEqual(ids("topic 說法"), [["n12"], 0], "每個詞都要符合，可以分別在 topic 與 text，不分大小寫");
  assert.deepEqual(ids("topic 沒有這個詞"), [[], 0]);
  assert.deepEqual(ids("內容", { limit: 2 }), [["n10", "n9"], 8]);
  assert.deepEqual(ids("內容", { maxTokens: 20 }), [["n10", "n9"], 8], "剛好等於上限可以");
  assert.deepEqual(ids("內容", { maxTokens: 19 }), [["n10"], 9]);
  notes.add(input("長的", "長".repeat(30) + "內容"));
  assert.deepEqual(ids("內容", { maxTokens: 20 }), [[], 11], "遇到放不下的就停，不跳過");
  assert.throws(() => notes.search("  ", ANY), Error, "query 空白");
  for (const bad of [0, -1, 1.5, NaN]) for (const field of ["limit", "maxTokens"]) assert.throws(() => notes.search("內容", { ...ANY, [field]: bad }), Error, `沒有擋下 ${field} ${bad}`);
});

test("6. 從外面改不到裡面的筆記", () => {
  const notes = store();
  const mine = input("單位", "單位是分");
  const attempt = (change: () => void) => { try { change(); } catch (error) { assert.ok(error instanceof TypeError); } };
  const intact = (message: string) => assert.deepEqual(notes.history("單位").map((n) => [n.text, n.status, n.sources]), [["單位是分", "active", ["s1#1"]]], message);
  const added = notes.add(mine);
  attempt(() => { mine.sources.push("s9#9"); });
  intact("改傳入的物件");
  for (const [name, note] of [["add", added], ["history", notes.history("單位")[0]!], ["search", notes.search("單位", ANY).notes[0]!]] as const) {
    attempt(() => { note.text = "偷改"; });
    attempt(() => { note.status = "superseded"; });
    attempt(() => { note.sources.push("s9#9"); });
    intact(`改 ${name} 回傳的物件`);
  }
  const next = notes.supersede("n1", input("單位", "改成元"));
  attempt(() => { next.sources.push("s9#9"); });
  assert.deepEqual(notes.history("單位")[1]!.sources, ["s1#1"], "改 supersede 回傳的物件");
});
