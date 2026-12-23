import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { runToolEval, supportTools, TASKS, toolCalls, totalTokens, transcript, type Trial, type Version } from "./main.ts";

const evaluate = (specs: Version, responses: Version) => runToolEval((world) => supportTools(world, specs, responses));
const passed = (trials: Trial[]) => trials.filter((t) => t.passed).length;

test("v2 通過率更高，呼叫次數與 token 都更少", async () => {
  const [v1, v2] = [await evaluate("v1", "v1"), await evaluate("v2", "v2")];
  assert.ok(passed(v1) < passed(v2));
  assert.equal(passed(v2), TASKS.length);
  assert.ok(toolCalls(v2) < toolCalls(v1) / 2);
  assert.ok(totalTokens(v2) < totalTokens(v1) / 2);
});

test("只改規格就能全部通過，但代價高；只看通過率會漏掉回傳的問題", async () => {
  const [specsOnly, v2] = [await evaluate("v2", "v1"), await evaluate("v2", "v2")];
  assert.equal(passed(specsOnly), passed(v2));
  assert.ok(totalTokens(specsOnly) > totalTokens(v2) * 2);
  assert.match(specsOnly.flatMap((t) => transcript(t.history)).join("\n"), /E422/);
  assert.doesNotMatch(v2.flatMap((t) => transcript(t.history)).join("\n"), /錯誤：/);
});

test("只改回傳還不夠：分不出該用哪個工具，要寫入的任務仍然失敗", async () => {
  const failed = (await evaluate("v1", "v2")).filter((t) => !t.passed).map((t) => t.task);
  assert.deepEqual(failed, ["追蹤並留備註", "保留：三個步驟", "保留：只留備註"]);
});

test("v2 只要拿掉「編號由哪個工具取得」這句說明，追蹤任務就會退步", async () => {
  const trials = await runToolEval((world) => supportTools(world, "v2", "v2").map((t) =>
    ({ ...t, spec: JSON.parse(JSON.stringify(t.spec).replaceAll("，由 shop_orders_search 取得", "")) })));
  const failed = trials.filter((t) => !t.passed).map((t) => t.task);
  assert.deepEqual(failed, ["追蹤包裹", "追蹤並留備註", "保留：三個步驟", "保留：只留備註"]);
});

test("看結果，不看它怎麼說：聲稱加了備註卻沒加，算失敗", async () => {
  const task = TASKS.filter((t) => t.id === "保留：只留備註");
  const [trial] = await runToolEval((world) => supportTools(world, "v2", "v2"), task, () => fakeLlm("已加上備註！"));
  assert.equal(trial?.passed, false);
  assert.match(trial!.problems[0]!, /實際為 \[\]/);
});
