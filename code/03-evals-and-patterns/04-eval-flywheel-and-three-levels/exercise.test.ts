import assert from "node:assert/strict";
import test from "node:test";
import type { Check, Online, Release } from "./exercise.ts";

const { decide, evaluate }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const CASES = ["a", "b", "c", "d"];
/** reply 裡有 "bad" 的，judge 就判 fail。 */
const version = (...bad: string[]) => Object.fromEntries(CASES.map((id) => [id, { reply: bad.includes(id) ? `${id} bad` : id, tags: [id] }]));
const ok: Check = { name: "可以", hard: true, check: () => true };
const only = (name: string, hard: boolean, ...pass: string[]): Check => ({ name, hard, check: (o) => pass.includes(o.reply) });

/** 執行一次，記下 judge 被問了什麼，並確認傳入的資料沒有被改。 */
async function run(change: Partial<Release>) {
  const asked: string[] = [];
  const release: Release = {
    cases: [...CASES], outputs: { old: version("b"), new: version() }, baseline: "old", candidate: "new", checks: [ok], minSoftRate: 0,
    judge: async (id, output) => { asked.push(`${id}:${output.reply}`); return output.reply.includes("bad") ? "fail" : "pass"; },
    ...change,
  };
  const before = structuredClone(release.outputs);
  try {
    return { report: await evaluate(release), asked };
  } finally {
    assert.deepEqual(release.outputs, before, "不可以修改傳入的輸出");
  }
}

test("1. 硬性檢查一筆都不能錯，沒過就不問模型", async () => {
  const crash: Check = { name: "壞掉", hard: true, check: (o) => { if (o.reply === "b") throw new Error("bug"); return true; } };
  const { report, asked } = await run({ checks: [only("甲", true, "a", "c"), ok, crash] });
  assert.deepEqual(report.hardFailures, [{ caseId: "b", check: "甲" }, { caseId: "b", check: "壞掉" }, { caseId: "d", check: "甲" }]);
  assert.deepEqual([report.stoppedAt, report.level2], ["level1", null]);
  assert.deepEqual(asked, [], "第一層沒過，不要再花錢問模型");
  const sloppy = { name: "忘了回傳", hard: true, check: (() => Promise.resolve(false)) as unknown as Check["check"] };
  assert.equal((await run({ checks: [sloppy] })).report.hardFailures.length, 4, "只有 true 才算通過");
});

test("2. 軟性檢查看整體比例", async () => {
  const checks = [ok, only("短", false, "a", "b", "c"), only("禮貌", false, "a", "b", "c")];
  const pass = await run({ checks, minSoftRate: 0.75 });
  assert.deepEqual([pass.report.softRate, pass.report.stoppedAt, pass.report.hardFailures], [0.75, null, []], "剛好達到比例就通過");
  const fail = await run({ checks, minSoftRate: 0.76 });
  assert.deepEqual([fail.report.softRate, fail.report.stoppedAt, fail.asked], [0.75, "level1", []]);
  assert.deepEqual([(await run({ minSoftRate: 1 })).report.softRate, (await run({ minSoftRate: 1 })).report.stoppedAt], [null, null], "沒有軟性檢查，就不看比例");
  const both = await run({ checks: [only("甲", true, "a"), only("短", false, "a", "b")] });
  assert.equal(both.report.softRate, 0.5, "硬性檢查沒過，仍要回報軟性檢查的比例");
});

test("3. 總分變高，但有一題退步，還是要停", async () => {
  const { report, asked } = await run({ outputs: { old: version("a", "b"), new: version("d") } });
  assert.deepEqual(report, { stoppedAt: "level2", hardFailures: [], softRate: null, level2: { baselinePassed: 2, candidatePassed: 3, regressed: ["d"], improved: ["a", "b"] } });
  assert.equal(asked.length, 8, "兩個版本的每個案例各問一次");
  assert.equal(new Set(asked.map((x) => x.slice(0, 1))).size, 4);
});

test("4. 沒有退步就可以進入 A/B 測試", async () => {
  assert.deepEqual((await run({})).report.level2, { baselinePassed: 3, candidatePassed: 4, regressed: [], improved: ["b"] });
  assert.equal((await run({})).report.stoppedAt, null);
  const same = await run({ outputs: { old: version("b"), new: version("b") } });
  assert.deepEqual([same.report.stoppedAt, same.report.level2?.improved], [null, []], "兩邊都沒過不是退步");
  for (const value of ["Pass", true, null, undefined, "pass "]) {
    await assert.rejects(run({ judge: async (id) => (id === "c" ? value : "pass") }), /c/, `沒有擋下評分 ${value}`);
  }
});

test("5. 資料不完整就報錯，也不共用物件", async () => {
  let ran = 0;
  const counter: Check = { name: "計數", hard: true, check: () => { ran++; return true; } };
  const rejects = (change: Partial<Release>, pattern: RegExp, name: string) => assert.rejects(run({ checks: [counter], ...change }), (e: Error) => pattern.test(e.message) && e.message !== "TODO", `沒有擋下：${name}`);
  const { c: _, ...missing } = version();
  await rejects({ cases: [] }, /./, "空的案例");
  await rejects({ cases: ["a", "a"] }, /./, "重複的案例");
  await rejects({ candidate: "old" }, /./, "和自己比較");
  await rejects({ candidate: "v9" }, /v9/, "缺少新版本");
  await rejects({ baseline: "v8" }, /v8/, "缺少基準版本");
  await rejects({ outputs: { old: version(), new: missing } }, /c/, "新版本缺少案例");
  await rejects({ outputs: { old: missing, new: version() } }, /c/, "基準版本缺少案例");
  for (const minSoftRate of [-0.1, 1.1, NaN]) await rejects({ minSoftRate }, /./, `minSoftRate ${minSoftRate}`);
  assert.equal(ran, 0, "先檢查資料，再執行檢查");

  const vandal: Check = { name: "會改資料", hard: true, check: (o) => { o.reply = "bad"; (o.tags as string[]).push("x"); return true; } };
  const witness: Check = { name: "後面的檢查", hard: true, check: (o) => !o.reply.includes("bad") && (o.tags as string[]).length === 1 };
  const { report } = await run({ checks: [vandal, witness], judge: async (_id, o) => { (o.tags as string[]).push("y"); return o.reply === "bad" ? "fail" : "pass"; } });
  assert.deepEqual([report.hardFailures, report.stoppedAt], [[], null], "前面的檢查改了資料，不可以影響後面");
});

test("6. A/B 測試：先看人數，再看護欄，最後看目標", () => {
  const now: Online = { users: 1000, resolved: 600, escalated: 100 };
  const go = (candidate: Partial<Online>, minUsers = 100, current = now) => decide(current, { ...now, ...candidate }, minUsers);
  assert.equal(go({ resolved: 601 }), "ship");
  assert.equal(go({ resolved: 900, escalated: 101 }), "rollback", "解決變多，但轉真人也變多");
  assert.equal(go({}), "no_gain", "一樣不算變好");
  assert.equal(go({ resolved: 500 }), "no_gain");
  assert.equal(go({ users: 100, resolved: 70, escalated: 10 }), "ship", "人數不同，要比較比例");
  assert.equal(go({ users: 100, resolved: 70, escalated: 11 }), "rollback", "人數不同，要比較比例");
  assert.equal(go({ users: 99, resolved: 0, escalated: 99 }), "wait", "人數不夠，先不要下結論");
  assert.equal(go({}, 100, { users: 99, resolved: 0, escalated: 0 }), "wait", "目前版本的人數也要夠");
  assert.equal(decide({ users: 3, resolved: 1, escalated: 0 }, { users: 9, resolved: 3, escalated: 0 }, 1), "no_gain");
  for (const bad of [{ users: -1 }, { resolved: 1001 }, { escalated: 1001 }, { resolved: 1.5 }, { escalated: NaN }, { resolved: -1 }]) {
    assert.throws(() => go(bad), (e: Error) => e.message !== "TODO", `沒有擋下 ${JSON.stringify(bad)}`);
    assert.throws(() => go({}, 100, { ...now, ...bad }), (e: Error) => e.message !== "TODO", `目前版本也要檢查：${JSON.stringify(bad)}`);
  }
  for (const minUsers of [0, 1.5, NaN]) assert.throws(() => go({}, minUsers), (e: Error) => e.message !== "TODO", `沒有擋下 minUsers = ${minUsers}`);
});
