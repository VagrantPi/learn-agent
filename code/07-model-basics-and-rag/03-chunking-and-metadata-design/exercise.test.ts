import assert from "node:assert/strict";
import test from "node:test";
import type { Doc, Options } from "./exercise.ts";

const { chunkDocument }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const doc = (text: string, change: Partial<Doc> = {}): Doc => ({
  id: "refund", tenantId: "shop-a", roles: ["support", "sales"], version: "v2", effectiveFrom: "2027-01-01", text, ...change,
});
const cut = (text: string, chunkSize = 20, overlap = 0) => chunkDocument(doc(text), { chunkSize, overlap });
const texts = (...args: Parameters<typeof cut>) => cut(...args).map((c) => c.text);

test("1. 每一段都帶著來源、權限、版本與章節", () => {
  assert.deepEqual(cut("# 退貨規定\n七天內可退。\n## 生鮮\n不適用。"), [
    { id: "refund@v2#0", docId: "refund", tenantId: "shop-a", roles: ["support", "sales"], version: "v2", effectiveFrom: "2027-01-01", section: ["退貨規定"], index: 0, text: "七天內可退。", oversized: false },
    { id: "refund@v2#1", docId: "refund", tenantId: "shop-a", roles: ["support", "sales"], version: "v2", effectiveFrom: "2027-01-01", section: ["退貨規定", "生鮮"], index: 1, text: "不適用。", oversized: false },
  ]);
});

test("2. 標題的層級：同級或更深的舊標題要移除", () => {
  const sections = cut("前言\n# A\na\n## B\nb\n### C\nc\n## D\nd\n# E\ne").map((c) => c.section.join(">"));
  assert.deepEqual(sections, ["", "A", "A>B", "A>B>C", "A>D", "E"]);
  assert.deepEqual(cut("# A\n### 跳級\nx\n## B\ny").map((c) => c.section), [["A", "跳級"], ["A", "B"]]);
  assert.deepEqual(cut("#沒有空格\n####### 七個").map((c) => [c.section, c.text]), [[[], "#沒有空格\n####### 七個"]], "這兩種都不是標題");
});

test("3. 裝得下就合併，剛好等於上限也算裝得下，但不可以跨越標題", () => {
  assert.deepEqual(texts("aaaa\n\nbbbb\n\ncccc", 10), ["aaaa\n\nbbbb", "cccc"], "4 + 2 + 4 剛好是 10");
  assert.deepEqual(texts("aaaa\n\nbbbb", 9), ["aaaa", "bbbb"], "中間的兩個換行也要算長度");
  assert.deepEqual(texts("aa\n## 新的一節\nbb", 100), ["aa", "bb"]);
  assert.deepEqual(texts("## 同名\naa\n## 同名\nbb", 100), ["aa", "bb"], "標題的名稱相同，也是不同的兩節");
  assert.deepEqual(texts("第一行\n第二行\n\n\n\n下一段", 100), ["第一行\n第二行\n\n下一段"], "同一段的換行要保留");
});

test("4. 過長的段落用滑動視窗，結尾不可以多出重複的一片", () => {
  assert.deepEqual(texts("abcdefghij", 4, 0), ["abcd", "efgh", "ij"]);
  assert.deepEqual(texts("abcdefghij", 4, 2), ["abcd", "cdef", "efgh", "ghij"], "切到 j 就停，不可以再多一片 ij");
  assert.deepEqual(texts("abcd", 4, 2), ["abcd"], "剛好裝得下就不用切");
  assert.deepEqual(texts("a\n\nbcdefg\n\nh", 5, 0), ["a", "bcdef", "g", "h"], "切出來的每一片不和前後合併");
  assert.deepEqual(texts("aa\n\nbb", 3, 2), ["aa", "bb"], "沒有切斷的段落之間不需要重疊");
});

test("5. 程式碼不切斷，裡面的空行、# 和 | 都是程式碼", () => {
  const code = "```sh\n# 這是註解\n\n| 也不是表格\n```";
  const [only, ...rest] = cut(`# 安裝\n${code}`, 10);
  assert.deepEqual([only!.text, only!.oversized, only!.section, rest.length], [code, true, ["安裝"], 0]);
  assert.deepEqual(cut(`說明\n${code}\n結尾`, 100).map((c) => [c.text, c.oversized]), [[`說明\n\n${code}\n\n結尾`, false]], "裝得下就照常合併，不算過長");
  assert.deepEqual(texts("```\na\n```\n```\nb\n```", 9), ["```\na\n```", "```\nb\n```"], "兩個相鄰的程式碼是兩個區塊");
  assert.deepEqual(texts("```\na\n\n# b", 5), ["```\na\n\n# b"], "沒有結尾的程式碼，到文件最後為止");
});

test("6. 表格不切斷，前後的文字分開", () => {
  const table = "| 等級 | 運費 |\n| 金卡 | 免費 |";
  const chunks = cut(`運費如下\n${table}\n以上`, 10);
  assert.deepEqual(chunks.map((c) => [c.text, c.oversized]), [["運費如下", false], [table, true], ["以上", false]]);
  assert.deepEqual(chunks.map((c) => c.index), [0, 1, 2]);
  assert.deepEqual(cut(table, table.length).map((c) => c.oversized), [false], "剛好等於上限，不算過長");
});

test("7. emoji 算一個字，Windows 的換行也要能讀", () => {
  assert.deepEqual(texts("😀😁😂🤣😃", 2, 1), ["😀😁", "😁😂", "😂🤣", "🤣😃"], "不可以把 emoji 切成兩半");
  assert.deepEqual(texts("😀😁\n\n😂", 5), ["😀😁\n\n😂"], "合併時也要用字數計算");
  assert.deepEqual(cut("# A\r\naa\r\n\r\nbb", 10).map((c) => [c.section, c.text]), [[["A"], "aa\n\nbb"]]);
});

test("8. 缺少來源、權限或內容的文件要拒絕", () => {
  const options = { chunkSize: 10, overlap: 0 };
  assert.equal(chunkDocument(doc("內容", { effectiveFrom: "2028-02-29" }), options).length, 1, "閏年的 2 月 29 日存在");
  const bad: Partial<Doc>[] = [
    { id: " " }, { tenantId: "" }, { version: "" }, { roles: [] }, { roles: ["support", " "] }, { text: " \n " }, { text: "# 只有標題\n## 沒有內容" },
    { effectiveFrom: "2027-02-30" }, { effectiveFrom: "2027/01/01" }, { effectiveFrom: "" }, { effectiveFrom: "2027-1-1" },
  ];
  for (const change of bad) assert.throws(() => chunkDocument(doc("內容", change), options), `應該拒絕：${JSON.stringify(change)}`);
});

test("9. 會無限迴圈或切不出東西的設定要拒絕", () => {
  assert.equal(chunkDocument(doc("內容"), { chunkSize: 1, overlap: 0 }).length, 2);
  const bad: Options[] = [
    { chunkSize: 0, overlap: 0 }, { chunkSize: -5, overlap: 0 }, { chunkSize: 2.5, overlap: 0 }, { chunkSize: NaN, overlap: 0 }, { chunkSize: Infinity, overlap: 0 },
    { chunkSize: 5, overlap: 5 }, { chunkSize: 5, overlap: 6 }, { chunkSize: 5, overlap: -1 }, { chunkSize: 5, overlap: 1.5 }, { chunkSize: 5, overlap: NaN },
  ];
  for (const options of bad) assert.throws(() => chunkDocument(doc("短"), options), `應該拒絕：chunkSize ${options.chunkSize}、overlap ${options.overlap}`);
});

test("10. 改其中一段，不影響其他段和原本的文件", () => {
  const source = doc("# A\nabcdefgh");
  const before = structuredClone(source);
  const [first, second] = chunkDocument(source, { chunkSize: 4, overlap: 0 });
  first!.roles.push("everyone");
  first!.section.push("改掉");
  assert.deepEqual(second!.roles, ["support", "sales"], "每一段要有自己的 roles");
  assert.deepEqual(second!.section, ["A"], "每一段要有自己的 section");
  assert.deepEqual(source, before, "不可以改到傳進來的 doc");
});
