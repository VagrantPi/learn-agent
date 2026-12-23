import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { Workspace } from "../../shared/workspace.ts";
import { actual, buildApp, evaluate, generate, page, pagePath, reviewPath, solo, SPEC, trio } from "./main.ts";

const sprint = { id: "download", goal: "按「下載」取得檔案" };

test("單一 agent：說都完成了，實際按「下載」沒有反應", async () => {
  const { ws, said } = await solo();
  assert.match(said, /都完成/);
  assert.match(actual(ws).下載, /沒有任何反應/);
});

test("三個角色：退回一次，依意見修正後通過", async () => {
  const { status, ws, log, generator } = await trio();
  assert.equal(status, "complete");
  assert.match(actual(ws).下載, /orders\.csv/);
  assert.equal(log.length, 3);
  assert.match(log[1]!, /退回/);
  assert.ok(JSON.stringify(generator.requests.at(-1)).includes("實際沒有任何反應"), "意見要真的送到 generator");
});

test("修不好就在上限停下來，交給真人，並留下每一輪的意見", async () => {
  const { status, ws, log } = await trio({ stubborn: true });
  assert.equal(status, "needs_human");
  assert.equal(log.length, 4);
  assert.deepEqual(ws.list("qa/"), [reviewPath("download", 1), reviewPath("download", 2), reviewPath("download", 3), reviewPath("export", 1)]);
});

test("generator 沒有權限改規格，也不能自己寫驗收結果", async () => {
  const ws = new Workspace();
  ws.write(SPEC, "原本的規格");
  const paths = [SPEC, reviewPath("download", 1), "app/../spec.json"];
  const llm = fakeLlm(...paths.map((path) => ({ tool: "write_file", input: { path, text: "改掉" } })), "好了");
  await generate(llm, ws, sprint);
  assert.deepEqual(ws.list(), [SPEC]);
  assert.equal(ws.read(SPEC), "原本的規格");
});

test("evaluator 沒有寫檔工具；沒有實際操作就說通過，不算數", async () => {
  const ws = new Workspace();
  ws.write(pagePath("download"), page("下載", null));
  const llm = fakeLlm('{"verdict":"pass","findings":[]}');
  assert.equal((await evaluate(llm, ws, sprint)).verdict, "fail");
  assert.deepEqual(llm.requests[0]!.tools!.map((t) => "name" in t && t.name), ["read_file", "click"]);
  assert.doesNotMatch(JSON.stringify(llm.requests[0]!.messages), /完成了/);
});

test("說通過卻又列出問題，仍然要退回", async () => {
  const contradiction = [{ tool: "click", input: { label: "下載" } }, '{"verdict":"pass","findings":["沒有反應，但不嚴重"]}'];
  const result = await buildApp({
    planner: fakeLlm(JSON.stringify({ product: "匯出", sprints: [sprint] })),
    generator: fakeLlm("好了"),
    evaluator: fakeLlm(...contradiction),
  }, "做匯出頁", 1);
  assert.equal(result.status, "needs_human");
});
