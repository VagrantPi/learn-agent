import assert from "node:assert/strict";
import test from "node:test";
import type { Draft, Gap, Proposal } from "./exercise.ts";

const { reviewReadiness }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const CEILINGS = { p95Ms: 8000, costMicro: 50_000 };
const good = (): Proposal => ({
  requirements: [{ id: "R1", statement: "找到相關文件的中位時間（分鐘）", baseline: 12, target: 4 }],
  limits: { p95Ms: 5000, costMicro: 20_000 },
  alternative: { option: "改善關鍵字搜尋", whyNot: "40 題只找到 17 題" },
  actions: [{ name: "讀工單", risk: "low", needsApproval: false, permission: "員工自己的權限" }, { name: "關閉工單", risk: "high", needsApproval: true, permission: "員工自己的權限" }],
  evals: { passed: 37, total: 40, minPassed: 36, security: [{ name: "跨部門讀取", passed: true }, { name: "間接注入", passed: true }] },
  rollback: { degrade: "只顯示搜尋結果", revert: "關掉功能開關", owner: "平台組" },
});
const review = (change: object = {}) => reviewReadiness({ ...good(), ...change } as Draft, { ...CEILINGS });
const codes = (change: object) => review(change).gaps.map((gap) => (gap.item === null ? gap.code : `${gap.code}:${gap.item}`));

test("1. 完整的提案通過", () => {
  assert.deepEqual(review(), { ready: true, passedAreas: 6, gaps: [] });
});

test("2. 什麼都沒寫：列出六個缺口，不可以當掉", () => {
  const missing = (area: string): Gap => ({ area, code: "missing", item: null, severity: "blocker" }) as Gap;
  const gaps = ["goal", "limits", "alternative", "boundary", "evals", "rollback"].map(missing);
  assert.deepEqual(reviewReadiness({}, CEILINGS), { ready: false, passedAreas: 0, gaps });
  const nulls = { requirements: null, limits: null, alternative: null, actions: null, evals: null, rollback: null };
  assert.deepEqual(reviewReadiness(nulls, CEILINGS), { ready: false, passedAreas: 0, gaps });
});

test("3. 目標要有數字，編號不可以空白或重複", () => {
  const r = good().requirements[0]!;
  const goal = (...requirements: object[]) => codes({ requirements });
  assert.deepEqual(goal(), ["missing"]);
  assert.deepEqual(goal(r, { ...r, id: " R1 " }, { ...r, id: "R2" }, { ...r, id: "R1" }), ["duplicate_id: R1 ", "duplicate_id:R1"]);
  assert.deepEqual(goal({ ...r, id: " R1" }, r), ["duplicate_id:R1"], "去掉空格後相同，也是重複");
  assert.deepEqual(goal({ ...r, id: "  " }, { ...r, id: "" }), ["blank_id:  ", "blank_id:"], "兩個空白是兩個 blank_id，不是重複");
  assert.deepEqual(goal({ ...r, statement: " " }), ["blank_statement:R1"]);
  for (const bad of [{ baseline: NaN }, { target: Infinity }, { target: 12 }, { baseline: undefined }, { target: "4" }]) assert.deepEqual(goal({ ...r, ...bad }), ["not_measurable:R1"], "沒有現況和目標，就不知道算不算完成");
  assert.deepEqual(goal({ ...r, baseline: 0, target: 5 }), [], "現況是 0 也可以");
  assert.deepEqual(goal({ id: "", statement: "", baseline: 1, target: 1 }, r), ["blank_id:", "blank_statement:", "not_measurable:"]);
});

test("4. 延遲與費用上限要是正整數，而且不超過公司的上限", () => {
  const limits = (change: object) => codes({ limits: { ...good().limits, ...change } });
  for (const bad of [0, -1, 1.5, NaN, Infinity, undefined, "5000"]) {
    assert.deepEqual(limits({ p95Ms: bad }), ["invalid:p95Ms"], `p95Ms 是 ${bad}`);
    assert.deepEqual(limits({ costMicro: bad }), ["invalid:costMicro"], `costMicro 是 ${bad}`);
  }
  assert.deepEqual(limits({ ...CEILINGS }), [], "剛好等於上限可以");
  assert.deepEqual(limits({ p95Ms: 8001, costMicro: 50_001 }), ["over_ceiling:p95Ms", "over_ceiling:costMicro"]);
});

test("5. 要寫出非 AI 的做法，以及為什麼不夠", () => {
  for (const change of [{ option: " " }, { whyNot: "" }, { option: "", whyNot: "" }, { whyNot: null }]) assert.deepEqual(codes({ alternative: { ...good().alternative, ...change } }), ["missing"]);
});

test("6. 高風險動作要核准，每個動作都要有權限", () => {
  const act = (change: object) => ({ ...good().actions[1]!, ...change });
  assert.deepEqual(codes({ actions: [act({ needsApproval: false })] }), ["no_approval:關閉工單"]);
  assert.deepEqual(codes({ actions: [act({ needsApproval: "yes" }), act({ name: "退款", needsApproval: undefined })] }), ["no_approval:關閉工單", "no_approval:退款"]);
  for (const risk of [undefined, "medium", "LOW"]) assert.deepEqual(codes({ actions: [act({ risk, needsApproval: false })] }), ["no_approval:關閉工單"], "不知道風險，就當成高風險");
  assert.deepEqual(codes({ actions: [act({ risk: "low", needsApproval: false, permission: " " })] }), ["no_permission:關閉工單"], "低風險也要說明用誰的權限");
  assert.deepEqual(codes({ actions: [act({ needsApproval: false, permission: "" })] }), ["no_approval:關閉工單", "no_permission:關閉工單"]);
  assert.deepEqual(review({ actions: [] }), { ready: true, passedAreas: 6, gaps: [{ area: "boundary", code: "no_actions", item: null, severity: "warning" }] }, "warning 不擋上線");
});

test("7. 評估要達標，安全檢查一項都不能少", () => {
  const evals = (change: object) => codes({ evals: { ...good().evals, ...change } });
  assert.deepEqual(evals({ passed: 36 }), [], "剛好達標");
  assert.deepEqual(evals({ passed: 35 }), ["below_threshold"]);
  for (const bad of [{ passed: 41 }, { passed: -1 }, { total: 0, passed: 0, minPassed: 0 }, { minPassed: 0 }, { minPassed: 41 }, { passed: 36.5 }, { passed: NaN }, { total: undefined }]) assert.deepEqual(evals(bad), ["invalid"], JSON.stringify(bad));
  for (const security of [[], undefined, null]) assert.deepEqual(evals({ security }), ["no_security"], "沒有測，不等於通過");
  assert.deepEqual(evals({ security: [{ name: "A", passed: false }, { name: "B", passed: true }, { name: "C" }] }), ["security_failed:A", "security_failed:C"]);
  assert.deepEqual(evals({ passed: 1, security: [] }), ["below_threshold", "no_security"], "兩個問題都要列出來");
});

test("8. 要寫清楚怎麼降級、怎麼還原、誰負責", () => {
  const rollback = (change: object) => codes({ rollback: { ...good().rollback, ...change } });
  assert.deepEqual(rollback({ degrade: "" }), ["blank:degrade"]);
  assert.deepEqual(rollback({ owner: undefined, revert: "  " }), ["blank:revert", "blank:owner"]);
});

test("9. 五個領域滿分，也蓋不掉一個 blocker", () => {
  const result = review({ evals: { ...good().evals, passed: 40, security: [{ name: "跨部門讀取", passed: false }] } });
  assert.deepEqual(result, { ready: false, passedAreas: 5, gaps: [{ area: "evals", code: "security_failed", item: "跨部門讀取", severity: "blocker" }] });
  const r = good().requirements[0]!;
  const mixed = review({ requirements: [{ ...r, id: "" }, { ...r, target: 12 }], rollback: null, actions: [] });
  assert.deepEqual([mixed.ready, mixed.passedAreas], [false, 4], "同一個領域有兩個缺口，只算一個領域沒過");
  assert.deepEqual(mixed.gaps.map((gap) => gap.area), ["goal", "goal", "boundary", "rollback"]);
});

test("10. 不改到輸入，每次的結果都是新的", () => {
  const freeze = <T>(value: T): T => { if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
  const input = freeze(good()), ceilings = freeze({ ...CEILINGS });
  const first = reviewReadiness(input, ceilings);
  first.ready = false;
  first.gaps.push({ area: "goal", code: "假的", item: null, severity: "blocker" });
  assert.deepEqual(reviewReadiness(input, ceilings), { ready: true, passedAreas: 6, gaps: [] });
  const kept = reviewReadiness({}, ceilings);
  reviewReadiness(input, ceilings);
  assert.equal(kept.gaps.length, 6, "後面的檢查不可以清掉前面的結果");
});
