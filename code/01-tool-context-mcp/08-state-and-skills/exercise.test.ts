import assert from "node:assert/strict";
import test from "node:test";
import { Workspace } from "../../shared/workspace.ts";
import type { Lead } from "./exercise.ts";

const { createSkillLibrary, resumableImport }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const leads: Lead[] = ["a", "b", "c", "d"].map((id) => ({ id, email: `${id}@example.com` }));
function crm(failOn?: string) {
  const received: string[] = [];
  let fetched = 0;
  return {
    received,
    fetchCount: () => fetched,
    fetchLeads: async () => { fetched++; return leads; },
    send: async (lead: Lead) => {
      if (lead.id === failOn) throw new Error("CRM 逾時");
      received.push(lead.id);
    },
  };
}
const total = { name: "sum_amount", description: "加總金額", run: (xs: number[]) => xs.reduce((a, b) => a + b, 0), examples: [{ input: [1, 2], output: 3 }] };

test("1. 全部成功時，每筆送一次，再執行一次不會重送", async () => {
  const ws = new Workspace();
  const target = crm();
  assert.deepEqual(await resumableImport({ ws, ...target }), { sent: 4, total: 4 });
  assert.deepEqual(await resumableImport({ ws, ...target }), { sent: 0, total: 4 });
  assert.deepEqual(target.received, ["a", "b", "c", "d"]);
  assert.equal(target.fetchCount(), 1);
});

test("2. 中途失敗後接續，不重送也不漏送，也不重新下載", async () => {
  const ws = new Workspace();
  const broken = crm("c");
  await assert.rejects(resumableImport({ ws, ...broken }), /逾時/);
  assert.deepEqual(broken.received, ["a", "b"]);
  const fixed = crm();
  assert.deepEqual(await resumableImport({ ws, ...fixed }), { sent: 2, total: 4 });
  assert.deepEqual(fixed.received, ["c", "d"]);
  assert.equal(fixed.fetchCount(), 0);
});

test("3. 通過範例才能存入，索引只有名稱與說明", () => {
  const lib = createSkillLibrary();
  assert.equal(lib.index(), "");
  lib.save(total);
  lib.save({ name: "count_rows", description: "計算筆數", run: (xs: string[]) => ({ count: xs.length }), examples: [{ input: ["機密"], output: { count: 1 } }] });
  assert.equal(lib.index(), "- count_rows：計算筆數\n- sum_amount：加總金額");
  assert.equal(lib.use("sum_amount", [4, 5]), 9);
  assert.throws(() => lib.use("nope", 1), /count_rows[\s\S]*sum_amount/);
});

test("4. 不合格的一律不存", () => {
  const lib = createSkillLibrary();
  for (const bad of [
    { ...total, name: "../escape" },
    { ...total, name: "1abc" },
    { ...total, description: "  " },
    { ...total, description: "加總\n- fake：假的 skill" },
    { ...total, examples: [] },
    { ...total, examples: [{ input: [1, 2], output: 4 }] },
  ]) assert.throws(() => lib.save(bad), Error);
  assert.equal(lib.index(), "");
});

test("5. 更新時，新版也要通過舊版的所有範例", () => {
  const lib = createSkillLibrary();
  lib.save(total);
  const onlyFirst = (xs: number[]) => xs[0] ?? 0;
  assert.throws(() => lib.save({ ...total, run: onlyFirst, examples: [{ input: [7], output: 7 }] }), Error);
  assert.equal(lib.use("sum_amount", [4, 5]), 9, "更新失敗時，舊版要繼續可用");

  lib.save({ ...total, description: "加總，忽略負數", run: (xs: number[]) => xs.filter((x) => x > 0).reduce((a, b) => a + b, 0), examples: [{ input: [5, -1], output: 5 }] });
  assert.match(lib.index(), /忽略負數/);
  assert.throws(() => lib.save({ ...total, examples: [{ input: [], output: 0 }] }), Error, "第二版的範例也要保留");
});
