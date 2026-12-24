import assert from "node:assert/strict";
import test from "node:test";
import type { Memory, Options, Proposal, Store } from "./exercise.ts";

const { applyBatch }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const NOW = "2026-12-24T00:00:00Z";
const LATER = "2027-06-01T00:00:00Z";
const options: Options = { sessionOf: new Map([["s1#1", "s1"], ["s1#2", "s1"], ["s2#1", "s2"], ["s3#1", "s3"]]), now: NOW, minSessions: 2 };
const memory = (id: string, text: string, sources = ["s1#1", "s2#1"], expiresAt: string | null = null): Memory => ({ id, text, sources, expiresAt });
const storeOf = (...memories: Memory[]): Store => ({ nextId: memories.length + 1, memories, appliedBatches: [], deletedSources: [] });
const add = (text: string, sources = ["s1#1", "s2#1"], expiresAt: string | null = null): Proposal => ({ op: "add", text, sources, expiresAt });

/** 套用一批，順便確認傳入的資料沒有被改，不管成功或失敗。 */
function run(store: Store, proposals: Proposal[], { id = "b1", ...change }: Partial<Options> & { id?: string } = {}): Store {
  const batch = { id, proposals };
  const before = structuredClone({ store, batch });
  try {
    return applyBatch(store, batch, { ...options, ...change });
  } finally {
    assert.deepEqual({ store, batch }, before, "不可以修改傳入的 store 或 batch");
  }
}
const rejects = (store: Store, proposal: Proposal, name: string) => assert.throws(() => run(store, [proposal]), /第 1 項/, `沒有擋下：${name}`);

test("1. 新增：依據要存在，而且來自足夠多的 session", () => {
  const result = run(storeOf(), [add(" 報表用 CSV ", ["s1#1", "s2#1", "s1#1"], LATER)]);
  assert.deepEqual(result, { nextId: 2, memories: [memory("m1", "報表用 CSV", ["s1#1", "s2#1"], LATER)], appliedBatches: ["b1"], deletedSources: [] });
  rejects(storeOf(), add("x", []), "沒有來源");
  rejects(storeOf(), add("x", ["s1#1"]), "只有一個 session");
  rejects(storeOf(), add("x", ["s1#1", "s1#1"]), "重複的來源充數");
  rejects(storeOf(), add("x", ["s1#1", "s1#2"]), "同一個 session 的兩筆");
  rejects(storeOf(), add("x", ["s1#1", "s2#1", "s9#9"]), "其中一個來源不存在");
  rejects(storeOf(), add(" "), "空白");
});

test("2. 重跑：同一批、換了批號、批次內重複，都不會多出一條", () => {
  const batch = [add("報表用 CSV"), add("報表用 CSV ", ["s2#1", "s3#1"])];
  const once = run(storeOf(), batch);
  assert.deepEqual(once.memories, [memory("m1", "報表用 CSV", ["s1#1", "s2#1", "s3#1"])], "相同的內容只留一條，來源合併");
  assert.deepEqual(run(once, batch), once, "同一批重跑，結果要完全相同");
  const again = run(once, batch, { id: "b2" });
  assert.deepEqual([again.memories, again.nextId, again.appliedBatches], [once.memories, once.nextId, ["b1", "b2"]], "換了批號，內容相同也不可以重複");
  const removal: Proposal[] = [{ op: "remove", id: "m1" }];
  const removed = run(storeOf(memory("m1", "a"), memory("m2", "b")), removal);
  assert.deepEqual(run(removed, removal), removed, "已經套用過的批次要直接略過，不可以報錯");
});

test("3. 合併：保留所有來源與最早的期限，編號不重複使用", () => {
  const store = storeOf(memory("m1", "用 CSV", ["s1#1", "s2#1"], LATER), memory("m2", "不要 Excel", ["s2#1", "s3#1"], "2027-01-01T00:00:00Z"), memory("m3", "其他"));
  const result = run(store, [{ op: "merge", ids: ["m1", "m2"], text: "報表用 CSV，不用 Excel" }, { op: "remove", id: "m4" }, add("新的")]);
  assert.deepEqual(result.memories, [memory("m3", "其他"), memory("m5", "新的")], "後面的提案看得到前面的結果，m4 刪除後不再使用");
  const merged = run(store, [{ op: "merge", ids: ["m2", "m1"], text: "用 CSV" }]);
  assert.deepEqual(merged.memories, [memory("m3", "其他"), memory("m4", "用 CSV", ["s2#1", "s3#1", "s1#1"], "2027-01-01T00:00:00Z")]);
  assert.equal(run(store, [{ op: "merge", ids: ["m1", "m3"], text: "x" }]).memories.at(-1)!.expiresAt, LATER, "有一條會過期，合併後也要會過期");
  assert.equal(run(storeOf(memory("m1", "a"), memory("m2", "b")), [{ op: "merge", ids: ["m1", "m2"], text: "x" }]).memories[0]!.expiresAt, null);
  const taipei = "2027-01-01T06:00:00+08:00"; // 換成 UTC 是前一天 22:00
  const zones = storeOf(memory("m1", "a", undefined, "2026-12-31T23:00:00Z"), memory("m2", "b", undefined, taipei));
  assert.equal(run(zones, [{ op: "merge", ids: ["m1", "m2"], text: "x" }]).memories[0]!.expiresAt, taipei, "比較期限時要考慮時區");
  rejects(store, { op: "merge", ids: ["m1"], text: "x" }, "只有一條");
  rejects(store, { op: "merge", ids: ["m1", "m1"], text: "x" }, "同一條合併兩次");
  rejects(store, { op: "merge", ids: ["m1", "m9"], text: "x" }, "m9 不存在");
  rejects(store, { op: "merge", ids: ["m1", "m2"], text: " " }, "空白");
  rejects(store, { op: "merge", ids: ["m1", "m2"], text: "其他" }, "和 m3 重複");
  rejects(store, { op: "remove", id: "m9" }, "刪除不存在的記憶");
});

test("4. 過期：到期的當下就移除，時區不同也要算對", () => {
  const at = (expiresAt: string) => run(storeOf(memory("m1", "a", undefined, expiresAt)), []).memories.length;
  assert.equal(at("2026-12-23T23:59:59Z"), 0);
  assert.equal(at(NOW), 0, "剛好到期也要移除");
  assert.equal(at("2026-12-24T00:00:01Z"), 1);
  assert.equal(at("2026-12-24T07:59:59+08:00"), 0, "台灣時間 07:59 早於 UTC 00:00");
  assert.equal(at("2026-12-23T23:00:00-05:00"), 1, "換成 UTC 還沒到期");
  for (const bad of [NOW, "2026-01-01T00:00:00Z", "明天"]) rejects(storeOf(), add("x", undefined, bad), `expiresAt ${bad}`);
  const applied = { ...storeOf(memory("m1", "a", undefined, NOW)), appliedBatches: ["b1"] };
  assert.deepEqual(run(applied, [add("b")]).memories, [], "批次套用過，仍要清理過期的記憶");
  rejects(storeOf(memory("m1", "a", undefined, NOW)), { op: "remove", id: "m1" }, "先清理，再處理提案");
});

test("5. 刪除：依據被刪的記憶一起移除，也不能再寫回來", () => {
  const store = { ...storeOf(memory("m1", "a", ["s1#1", "s2#1"]), memory("m2", "b", ["s2#1", "s3#1"])), deletedSources: ["s1#1"] };
  const result = run(store, []);
  assert.deepEqual([result.memories.map((m) => m.id), result.deletedSources], [["m2"], ["s1#1"]]);
  rejects(store, add("a", ["s1#1", "s2#1", "s3#1"]), "用已刪除的來源寫回");
});

test("6. 一項不合法，整批都不套用；回傳的內容不和傳入的共用", () => {
  const store = storeOf(memory("m1", "a"), memory("m2", "b"));
  assert.throws(() => run(store, [add("新的"), { op: "remove", id: "m1" }, add("猜測", ["s1#1"])]), /第 3 項/);
  const batch = { id: "b1", proposals: [add("c")] };
  const result = applyBatch(store, batch, options);
  const before = structuredClone({ store, batch });
  for (const m of result.memories) m.sources.push("偷改");
  result.appliedBatches.push("偷改");
  result.deletedSources.push("偷改");
  assert.deepEqual({ store, batch }, before, "回傳的內容不可以和傳入的共用物件");
});
