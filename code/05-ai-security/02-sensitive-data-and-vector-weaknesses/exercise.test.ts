import assert from "node:assert/strict";
import test from "node:test";
import type { Caller, Doc } from "./exercise.ts";

const { createStore }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

/** 分數是關鍵字出現的次數，並記下比對過哪些段落。 */
const setup = (...docs: Doc[]) => {
  const compared: string[] = [];
  const store = createStore((query, chunk) => { compared.push(chunk); return chunk.split(query).length - 1; });
  for (const doc of docs) store.upsert(doc);
  return { store, compared };
};
const doc = (id: string, text: string, tenantId = "甲", roles = ["staff"]): Doc => ({ id, tenantId, roles, text });
const STAFF: Caller = { tenantId: "甲", roles: ["staff"] };
const rejects = (run: () => unknown, message: string) => assert.throws(run, /^Error: (?!TODO)/, message);

test("1. 只找得到自己租戶、自己角色的文件", () => {
  const { store } = setup(doc("a", "調薪辦法"), doc("b", "調薪名單", "甲", ["hr"]), doc("c", "調薪預算", "乙"), doc("d", "調薪問答", "甲", ["hr", "staff"]));
  assert.deepEqual(store.search(STAFF, "調薪", 9), [{ docId: "a", text: "調薪辦法" }, { docId: "d", text: "調薪問答" }]);
  assert.deepEqual(store.search({ tenantId: "甲", roles: ["hr", "legal"] }, "調薪", 9).map((h) => h.docId), ["b", "d"], "有一個角色相同就可以");
  assert.deepEqual(store.search({ tenantId: "丙", roles: ["staff"] }, "調薪", 9), []);
});

test("2. 沒有權限的內容，連比對都不可以", () => {
  const { store, compared } = setup(doc("a", "調薪辦法"), doc("b", "調薪調薪 名單", "甲", ["hr"]), doc("c", "調薪調薪 預算", "乙"));
  const hits = store.search(STAFF, "調薪", 1);
  assert.deepEqual(compared, ["調薪辦法"], "score 只能拿到有權限的段落");
  assert.deepEqual(hits, [{ docId: "a", text: "調薪辦法" }], "先取前幾名再過濾，會把有權限的擠掉");
});

test("3. 缺少租戶或角色時要拒絕，不是看全部", () => {
  const { store, compared } = setup(doc("a", "調薪辦法"));
  const callers: [string, unknown][] = [
    ["沒有 tenantId", { roles: ["staff"] }], ["空白的 tenantId", { tenantId: " ", roles: ["staff"] }],
    ["沒有 roles", { tenantId: "甲" }], ["空的 roles", { tenantId: "甲", roles: [] }], ["空白的角色", { tenantId: "甲", roles: ["staff", ""] }],
  ];
  for (const [name, caller] of callers) rejects(() => store.search(caller as Caller, "調薪", 9), `應該拒絕：${name}`);
  assert.deepEqual(compared, []);
  for (const limit of [0, -1, 1.5, NaN]) rejects(() => store.search(STAFF, "調薪", limit), `沒有擋下 limit = ${limit}`);

  const bad: [string, Doc][] = [
    ["沒有角色的文件", doc("x", "內容", "甲", [])], ["空白角色的文件", doc("x", "內容", "甲", [" "])],
    ["沒有租戶的文件", doc("x", "內容", "")], ["沒有 id 的文件", doc(" ", "內容")],
  ];
  for (const [name, value] of bad) rejects(() => store.upsert(value), `不可以收：${name}`);
  assert.deepEqual(store.stats(), { docs: 1, chunks: 1 });
});

test("4. 更新文件時，舊的段落要消失", () => {
  const { store } = setup(doc("a", "調薪一\n\n調薪二\n\n\n\n調薪三"), doc("a", "調薪 乙的", "乙"));
  assert.deepEqual(store.stats(), { docs: 2, chunks: 4 }, "不同租戶的同一個 id 是兩份文件，空的段落不算");
  store.upsert(doc("a", "調薪新版"));
  assert.deepEqual(store.search(STAFF, "調薪", 9), [{ docId: "a", text: "調薪新版" }], "舊版的段落還留在索引裡");
  assert.deepEqual(store.stats(), { docs: 2, chunks: 2 });
  store.upsert(doc("a", "調薪新版", "甲", ["hr"]));
  assert.deepEqual(store.search(STAFF, "調薪", 9), [], "權限改了，要立刻生效");
});

test("5. 刪除後立刻找不到，索引也要清乾淨", () => {
  const { store, compared } = setup(doc("a", "調薪一\n\n調薪二"), doc("a", "調薪", "乙"), doc("b", "調薪 b"));
  assert.equal(store.markDeleted("甲", "a"), true);
  assert.deepEqual(store.search(STAFF, "調薪", 9).map((h) => h.docId), ["b"], "標記刪除後還找得到");
  assert.deepEqual(compared, ["調薪 b"], "標記刪除的段落也不可以比對");
  assert.deepEqual([store.markDeleted("甲", "a"), store.markDeleted("甲", "沒有")], [false, false]);
  assert.deepEqual(store.stats(), { docs: 3, chunks: 4 });
  assert.equal(store.purge(), 1);
  assert.deepEqual(store.stats(), { docs: 2, chunks: 2 }, "清除時，索引要一起清");
  assert.equal(store.purge(), 0);
  assert.equal(store.search({ tenantId: "乙", roles: ["staff"] }, "調薪", 9).length, 1, "不可以刪到別的租戶");

  store.markDeleted("甲", "b");
  store.upsert(doc("b", "調薪 新的 b"));
  assert.deepEqual([store.purge(), store.search(STAFF, "調薪", 9).length], [0, 1], "重新加入的文件不可以被清掉");
});

test("6. 排序、筆數與遮罩", () => {
  const { store } = setup(
    doc("a", "調薪"), doc("b", "無關"), doc("c", "調薪調薪調薪"), doc("d", "調薪"),
    doc("e", "調薪調薪 寄到 a.lin+hr@mail.jia.example，或打 0912345678、0987-654-321。單號 20912345678、09123456789、0912-345678，副本 b@c.example"),
  );
  assert.deepEqual(store.search(STAFF, "調薪", 9).map((h) => h.docId), ["c", "e", "a", "d"], "分數由大到小，同分照加入的順序，無關的不要");
  assert.equal(store.search(STAFF, "調薪", 2).length, 2);
  const hit = store.search(STAFF, "調薪", 2)[1]!;
  assert.equal(hit.text, "調薪調薪 寄到 [EMAIL]，或打 [PHONE]、[PHONE]。單號 20912345678、09123456789、0912-345678，副本 [EMAIL]", "要遮罩 Email 與手機，不可以誤傷其他數字");
  assert.deepEqual(Object.keys(hit).sort(), ["docId", "text"], "不可以把分數交出去");
});

test("7. 外面怎麼改，都不影響已經存好的", () => {
  const mine = doc("a", "調薪辦法", "甲", ["hr"]);
  const { store } = setup(mine);
  mine.roles.push("staff");
  mine.tenantId = "乙";
  assert.deepEqual(store.search(STAFF, "調薪", 9), [], "存好之後，權限不可以被外面修改");
  const hr = { tenantId: "甲", roles: ["hr"] };
  store.search(hr, "調薪", 9)[0]!.text = "被改掉";
  assert.equal(store.search(hr, "調薪", 9)[0]!.text, "調薪辦法", "修改結果不可以影響下一次");
});
