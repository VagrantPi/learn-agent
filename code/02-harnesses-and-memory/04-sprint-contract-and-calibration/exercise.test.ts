import assert from "node:assert/strict";
import test from "node:test";
import type { Result, Sample } from "./exercise.ts";
import { AGREED, VAGUE, type Contract } from "./main.ts";

const { calibrate, checkContract, gradeSprint, sealContract }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

/** 從談好的契約改一個地方，回傳檢查結果。順便確認檢查時沒有改到契約。 */
function edit(change: (c: Contract) => void): string {
  const contract = structuredClone(AGREED);
  change(contract);
  const before = structuredClone(contract);
  const problems = checkContract(contract);
  assert.deepEqual(contract, before, "檢查時不可以修改契約");
  return problems.join("；");
}
const results = (): Result[] => [{ id: "c1", passed: true, evidence: "取得 5 列" }, { id: "c2", passed: true, evidence: "顯示提示" }];

test("1. 契約：具體的可以開工，空白與模糊的退回", () => {
  assert.equal(edit(() => {}), "");
  assert.equal(edit((c) => { c.criteria[0]!.expected = "顯示「狀態正常」"; }), "", "「」裡是畫面上的字，可以用");
  assert.match(checkContract(VAGUE).join(), /c1/);
  assert.match(edit((c) => { c.criteria[1]!.expected = "顯示「完成」，操作順暢"; }), /c2/, "「」以外仍要檢查");
  assert.match(edit((c) => { c.criteria[1]!.expected = "「提示」正常，並顯示「完成」"; }), /c2/, "兩組「」中間的文字也要檢查");
  for (const field of ["covers", "action", "expected"] as const) assert.match(edit((c) => { c.criteria[1]![field] = " "; }), /c2/, `${field} 空白`);
  assert.notEqual(edit((c) => { c.criteria[1]!.id = " "; }), "", "id 空白");
});

test("2. 契約：每個交付項目都要有標準，每條標準都要對得上", () => {
  assert.match(edit((c) => { c.criteria.pop(); }), /空資料的提示/);
  assert.match(edit((c) => { c.deliverables.push("匯出紀錄"); }), /匯出紀錄/);
  assert.match(edit((c) => { c.criteria.push({ ...c.criteria[0]!, id: "c9", covers: "寄信通知" }); }), /c9/);
  assert.match(edit((c) => { c.criteria.push({ ...c.criteria[0]! }); }), /c1/, "id 重複");
  assert.notEqual(edit((c) => { c.deliverables.push("下載按鈕"); }), "", "交付項目重複");
  assert.notEqual(edit((c) => { c.deliverables.push(" "); c.criteria.push({ ...c.criteria[0]!, id: "c3", covers: " " }); }), "", "交付項目空白");
  assert.notEqual(checkContract({ sprint: "x", deliverables: [], criteria: [] }).length, 0, "空的契約");
  const both = edit((c) => { c.criteria[0]!.expected = "運作正常"; c.criteria[1]!.action = ""; });
  assert.ok(/c1/.test(both) && /c2/.test(both), "一次列出所有問題");
});

test("3. 談定之後，誰都不能改", () => {
  assert.throws(() => sealContract(VAGUE), (e: Error) => /c1/.test(e.message) && /空資料的提示/.test(e.message));
  const draft = structuredClone(AGREED);
  const sealed = sealContract(draft) as Contract;
  assert.deepEqual(sealed, AGREED);
  draft.criteria[0]!.expected = "有檔案就好";
  draft.criteria.pop();
  assert.deepEqual(sealed, AGREED, "改原本的物件，不可以影響談定的契約");
  assert.throws(() => { sealed.sprint = "x"; }, TypeError);
  assert.throws(() => { sealed.criteria[0]!.expected = "有檔案就好"; }, TypeError, "裡面的每一層都要凍結");
  assert.throws(() => sealed.criteria.pop(), TypeError);
  assert.throws(() => sealed.deliverables.push("x"), TypeError);
});

test("4. 驗收：逐條核對，漏掉、重複、沒有證據都不算通過", () => {
  const contract = structuredClone(AGREED);
  assert.deepEqual(gradeSprint(contract, results().reverse()), { passed: true, failures: [] });
  const [c1, c2] = results() as [Result, Result];
  const cases: [string, Result[], RegExp][] = [
    ["全部漏掉", [], /c1.*c2/],
    ["漏掉一條", [c1], /c2/],
    ["一條沒過", [c1, { ...c2, passed: false }], /c2/],
    ["先失敗後通過", [c1, { ...c2, passed: false }, c2], /c2/],
    ["先通過後失敗", [c1, c2, { ...c2, passed: false }], /c2/],
    ["相同的結果兩筆", [c1, c2, c2], /c2/],
    ["沒有證據", [c1, { ...c2, evidence: " " }], /c2/],
    ["契約外的標準", [c1, c2, { ...c1, id: "c7" }], /c7/],
    ["passed 是字串", [c1, { ...c2, passed: "false" as unknown as boolean }], /c2/],
  ];
  for (const [name, input, expected] of cases) {
    const { passed, failures } = gradeSprint(contract, input);
    assert.equal(passed, false, `不該通過：${name}`);
    assert.match(failures.join(), expected, name);
  }
});

type Page = { works: boolean; tags: string[] };
const sample = (id: string, human: "pass" | "fail", works: boolean): Sample<Page> => ({ id, human, output: { works, tags: [] } });
const SAMPLES = [sample("好 1", "pass", true), sample("壞 1", "fail", false), sample("好 2", "pass", true), sample("壞 2", "fail", true), sample("好 3", "pass", false)];
const zero = { falseAccepts: 0, falseRejects: 0 };

test("5. 校準：分開計算誤放行與誤攔截，剛好等於上限可以接受", async () => {
  const byWorks = async (o: Page) => (o.works ? "pass" : "fail");
  const found = { falseAccepts: ["壞 2"], falseRejects: ["好 3"], errors: [] };
  assert.deepEqual(await calibrate(SAMPLES, byWorks, { falseAccepts: 1, falseRejects: 1 }), { ...found, trusted: true });
  assert.deepEqual(await calibrate(SAMPLES, byWorks, { falseAccepts: 0, falseRejects: 1 }), { ...found, trusted: false });
  assert.deepEqual(await calibrate(SAMPLES, byWorks, { falseAccepts: 1, falseRejects: 0 }), { ...found, trusted: false });
  for (const limits of [{ falseAccepts: 0, falseRejects: 2 }, { falseAccepts: 2, falseRejects: 0 }]) assert.equal((await calibrate(SAMPLES, byWorks, limits)).trusted, false, "兩種錯誤各有上限，不能加起來比");
  assert.deepEqual(await calibrate(SAMPLES, async () => "pass", zero), { falseAccepts: ["壞 1", "壞 2"], falseRejects: [], errors: [], trusted: false });
  assert.deepEqual(await calibrate(SAMPLES, async () => "fail", zero), { falseAccepts: [], falseRejects: ["好 1", "好 2", "好 3"], errors: [], trusted: false });
});

test("6. 校準：樣本要有好有壞，不洩漏答案，出錯不算判斷", async () => {
  let calls = 0;
  const count = async () => { calls++; return "pass"; };
  const bad = [[], SAMPLES.filter((s) => s.human === "pass"), SAMPLES.filter((s) => s.human === "fail"), [...SAMPLES, SAMPLES[0]!]];
  for (const samples of bad) await assert.rejects(calibrate(samples, count, { falseAccepts: 9, falseRejects: 9 }));
  assert.equal(calls, 0, "樣本不合格，不必執行 evaluator");

  const samples = structuredClone(SAMPLES);
  const seen: unknown[][] = [];
  await calibrate(samples, async (...args) => { seen.push(structuredClone(args)); args[0].works = false; args[0].tags.push("改過"); return "pass"; }, zero);
  assert.deepEqual(seen, SAMPLES.map((s) => [s.output]), "evaluator 只能看到 output");
  assert.deepEqual(samples, SAMPLES, "evaluator 不可以改到樣本");

  const flaky = async (o: Page) => { if (!o.works) throw new Error("逾時"); return "PASS"; };
  assert.deepEqual(await calibrate(SAMPLES, flaky, { falseAccepts: 9, falseRejects: 9 }), { falseAccepts: [], falseRejects: [], errors: SAMPLES.map((s) => s.id), trusted: false });
});
