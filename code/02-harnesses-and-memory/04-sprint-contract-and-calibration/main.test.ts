import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { AGREED, compare, demoNegotiation, EVALUATORS, grade, HELD_OUT, negotiate, TUNING, VAGUE } from "./main.ts";

const evaluators = Object.values(EVALUATORS);

test("契約：模糊的標準被退回，意見和上一版都送回去，談好才結束", async () => {
  const { contract, rounds, generator } = await demoNegotiation();
  assert.equal(rounds, 2);
  assert.deepEqual(contract, AGREED);
  const second = String(generator.requests[1]!.messages[0]!.content);
  assert.match(second, /運作正常/);
  assert.match(second, /沒有任何標準/);
});

test("契約：談不攏就停下來；審查結果格式錯誤，不能當成同意", async () => {
  const stuck = fakeLlm('{"objections":["還是太模糊"]}', '{"objections":["還是太模糊"]}');
  await assert.rejects(negotiate(fakeLlm(JSON.stringify(VAGUE), JSON.stringify(VAGUE)), stuck, "下載", 2), /沒有共識/);
  await assert.rejects(negotiate(fakeLlm(JSON.stringify(VAGUE)), fakeLlm("{}"), "下載"), /格式錯誤/);
});

test("評分：平均 4 分，但功能沒過門檻，整個不通過", () => {
  assert.deepEqual(grade({ 產品深度: 5, 功能: 2, 視覺設計: 5, 程式品質: 4 }), { passed: false, failed: ["功能"], average: 4 });
  assert.equal(grade({ 產品深度: 3, 功能: 4, 視覺設計: 3, 程式品質: 3 }).passed, true);
  assert.equal(grade({ 產品深度: 3, 功能: NaN, 視覺設計: 3, 程式品質: 3 }).passed, false);
});

test("校準：過寬的會放行壞成果，過嚴的會擋下好成果", () => {
  const [loose, strict] = evaluators.map((e) => compare(TUNING, e));
  assert.deepEqual([loose!.falseAccepts.length, loose!.falseRejects.length], [2, 0]);
  assert.deepEqual([strict!.falseAccepts.length, strict!.falseRejects.length], [0, 2]);
  assert.equal(loose!.agreement, strict!.agreement, "一致率相同，錯的方向卻相反");
});

test("校準：調整後，沒看過的樣本也要判斷正確", () => {
  for (const samples of [TUNING, HELD_OUT]) assert.deepEqual(compare(samples, evaluators[2]!), { falseAccepts: [], falseRejects: [], agreement: `${samples.length} / ${samples.length}` });
});
