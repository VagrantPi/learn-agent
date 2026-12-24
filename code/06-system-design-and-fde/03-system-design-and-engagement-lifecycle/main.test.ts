import assert from "node:assert/strict";
import test from "node:test";
import { askModel, demoOnly, gate, ready, STEPS } from "./main.ts";

test("只有 demo：模型說可以，閘門擋下並列出六項缺口", async () => {
  assert.match(await askModel(), /建議上線/);
  const result = gate(demoOnly);
  assert.equal(result.ready, false);
  assert.equal(result.gaps.length, 6);
});

test("準備好的提案通過", () => {
  assert.deepEqual(gate(ready), { ready: true, gaps: [] });
});

test("只缺一項也不能上線", () => {
  assert.deepEqual(gate({ ...ready, rollback: null }), { ready: false, gaps: ["6 退路：出事時怎麼退回去？"] });
  assert.equal(gate({ ...ready, evals: { ...ready.evals!, securityPassed: false } }).ready, false);
  assert.equal(gate({ ...ready, evals: { ...ready.evals!, passed: 35 } }).ready, false);
});

test("有核准，但用共用的管理員帳號，仍然不行", () => {
  const highRiskActions = [{ name: "關閉工單", approval: true, permission: "管理員的共用帳號" }];
  assert.match(gate({ ...ready, highRiskActions }).gaps[0]!, /^4 邊界/);
});

test("六步依序排列", () => {
  assert.deepEqual(STEPS.map(({ step }) => step[0]), ["1", "2", "3", "4", "5", "6"]);
});
