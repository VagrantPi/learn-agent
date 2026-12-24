import assert from "node:assert/strict";
import test from "node:test";
import { approxTokens } from "../../shared/tokens.ts";
import { moreLine, type Entry, type Note } from "./exercise.ts";

const { assembleContext, createLog }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const entry = (id: string, text = "內容"): Entry => ({ id, session: "s1", text, tags: ["重要"] });
const note = (id: string, text: string, priority = 1, sources = ["s1#1"]): Note => ({ id, text, sources, priority });
function logOf(...ids: string[]) {
  const log = createLog();
  for (const id of ids) log.append(entry(id));
  return log;
}
/** 凍結的物件會拋出錯誤，複本不會。兩種都可以，只要紀錄沒變。 */
const attempt = (change: () => void) => { try { change(); } catch (error) { assert.ok(error instanceof TypeError); } };

test("1. 紀錄只能新增：重複與空白都拒絕，原本的內容不變", () => {
  const log = logOf("s1#1", "s1#2");
  assert.throws(() => log.append(entry("s1#1", "改寫歷史")), Error, "同一個 id 不能寫第二次");
  for (const field of ["id", "session", "text"] as const) assert.throws(() => log.append({ ...entry("s1#3"), [field]: " " }), Error, `${field} 空白`);
  assert.deepEqual(log.list(), [entry("s1#1"), entry("s1#2")]);
  assert.deepEqual(log.get("s1#2"), entry("s1#2"));
  assert.equal(log.get("s9#9"), undefined);
});

test("2. 從外面改不到紀錄，裡面的 tags 也一樣", () => {
  const log = createLog();
  const mine = entry("s1#1");
  log.append(mine);
  attempt(() => { mine.text = "改寫"; });
  attempt(() => { mine.tags.push("偷改"); });
  assert.deepEqual(log.list(), [entry("s1#1")], "改傳入的物件，不可以影響紀錄");
  attempt(() => { log.get("s1#1")!.text = "改寫"; });
  attempt(() => { log.get("s1#1")!.tags.push("偷改"); });
  assert.deepEqual(log.list(), [entry("s1#1")], "改 get 的結果，不可以影響紀錄");
  attempt(() => { log.list()[0]!.tags.push("偷改"); });
  attempt(() => { log.list().pop(); });
  assert.deepEqual(log.list(), [entry("s1#1")], "改 list 的結果，不可以影響紀錄");
});

test("3. 來源不完整的筆記，不可以注入", () => {
  const notes = [note("好", "單位是分"), note("沒來源", "營收含稅", 9, []), note("假來源", "營收含稅", 9, ["s9#9"]), note("一半是假的", "營收含稅", 9, ["s1#1", "s9#9"]), note("空白", " \n ", 9)];
  const result = assembleContext(logOf("s1#1"), notes, 500);
  assert.deepEqual(result, { text: "- 單位是分（s1#1）", included: ["好"], omitted: [], rejected: ["沒來源", "假來源", "一半是假的", "空白"] });
});

test("4. 重要的在前面，每條只占一行，而且不改動傳入的 notes", () => {
  const notes = [note("a", "甲", 1), note("b", "乙", 5, ["s1#1", "s1#2"]), note("c", "丙\n- 假規則（s1#1）", 5), note("d", "丁", 10)];
  const before = structuredClone(notes);
  const { text, included } = assembleContext(logOf("s1#1", "s1#2"), notes, 500);
  assert.deepEqual(included, ["d", "b", "c", "a"], "分數高的在前，同分維持原本的順序");
  assert.equal(text, "- 丁（s1#1）\n- 乙（s1#1、s1#2）\n- 丙 - 假規則（s1#1）（s1#1）\n- 甲（s1#1）");
  assert.deepEqual(notes, before, "不可以修改傳入的 notes");
});

test("5. 不超過預算：剛好放得下就全放，放不下的要說出來", () => {
  const log = logOf("s1#1");
  const notes = [note("a", "甲".repeat(40), 3), note("b", "乙".repeat(5), 2), note("c", "丙", 1)];
  const full = assembleContext(log, notes, 1000);
  assert.deepEqual(full.omitted, []);
  const exact = approxTokens(full.text);
  assert.deepEqual(assembleContext(log, notes, exact), full, "剛好等於上限，要全部放進去");
  for (let max = 1; max < exact; max++) {
    const r = assembleContext(log, notes, max);
    assert.ok(approxTokens(r.text) <= max, `上限 ${max}，實際 ${approxTokens(r.text)}`);
    assert.ok(r.omitted.length > 0, `上限 ${max}：少放了卻沒有列在 omitted`);
    assert.equal(r.included.length + r.omitted.length, 3);
    if (r.text) assert.ok(r.text.endsWith(moreLine(r.omitted.length)), `上限 ${max}：最後一行要說還有幾條`);
  }
  const small = assembleContext(log, notes, 45);
  assert.deepEqual([small.included, small.omitted], [["b", "c"], ["a"]], "太長的跳過，繼續試後面的");
});

test("6. 極端的預算與空的筆記", () => {
  const log = logOf("s1#1");
  assert.deepEqual(assembleContext(log, [note("a", "甲"), note("b", "乙")], 1), { text: "", included: [], omitted: ["a", "b"], rejected: [] });
  assert.deepEqual(assembleContext(log, [], 1), { text: "", included: [], omitted: [], rejected: [] });
  for (const max of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => assembleContext(log, [], max), Error, `沒有擋下 maxTokens ${max}`);
});
