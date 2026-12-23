import assert from "node:assert/strict";
import test from "node:test";
import { Workspace } from "../../shared/workspace.ts";
import type { Roles } from "./exercise.ts";
import { SPEC, reviewPath } from "./main.ts";

const { acceptPlan, decideReview, runHarness }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const PLAN = [{ id: "export", goal: "按「匯出」顯示工作編號" }, { id: "download", goal: "按「下載」取得檔案" }];
const ok = { verdict: "pass", tested: ["按下按鈕"], findings: [] };
const fail = (...findings: string[]) => ({ verdict: "fail", tested: ["按下按鈕"], findings });

/** 三個角色都照劇本，並記下被呼叫的順序與收到的回饋。reviews 依序取用，用完就一直通過。 */
function team(reviews: unknown[] = [], override: Partial<Roles> = {}) {
  const calls: string[] = [];
  const feedbacks: string[][] = [];
  const roles: Roles = {
    plan: async (request) => { calls.push(`plan ${request}`); return structuredClone(PLAN); },
    generate: async (ws, sprint, feedback) => {
      calls.push(`generate ${sprint.id}`);
      feedbacks.push(structuredClone(feedback));
      ws.write(`app/${sprint.id}.json`, `第 ${calls.length} 版`);
    },
    evaluate: async (_, sprint) => { calls.push(`evaluate ${sprint.id}`); return reviews.shift() ?? ok; },
    ...override,
  };
  return { roles, calls, feedbacks };
}

test("1. 規格：不合格就不開工，也不留下檔案", async () => {
  assert.deepEqual(acceptPlan([{ ...PLAN[0], note: "多的欄位" }]), [PLAN[0]]);
  const bad = [null, {}, [], [null], ["export"], [{ id: "export" }], [{ id: "export", goal: "  " }], [{ id: " ", goal: "x" }], [{ id: 1, goal: "x" }], [{ id: "../spec", goal: "x" }], [PLAN[0], PLAN[1], PLAN[0]]];
  for (const data of bad) {
    assert.throws(() => acceptPlan(data), Error, `沒有擋下 ${JSON.stringify(data)}`);
    const ws = new Workspace();
    const { roles, calls } = team([], { plan: async () => data });
    await assert.rejects(runHarness(ws, "做匯出頁", roles));
    assert.deepEqual([calls, ws.list(), ws.log()], [[], [], []], "規格不合格，不可以開工");
  }
});

test("2. 驗收結論：矛盾、沒操作、格式錯誤，都不算通過", () => {
  assert.deepEqual(decideReview(ok), { passed: true, feedback: [] });
  assert.deepEqual(decideReview(fail("下載沒有反應", " ")), { passed: false, feedback: ["下載沒有反應"] });
  assert.deepEqual(decideReview({ ...ok, findings: ["沒有反應，但不嚴重"] }), { passed: false, feedback: ["沒有反應，但不嚴重"] }, "說通過卻列出問題，要退回");
  const invalid = [null, undefined, "pass", {}, fail(), { ...ok, tested: [] }, { ...ok, tested: [" "] }, { ...ok, tested: "按下按鈕" }, { ...ok, findings: undefined }, { ...ok, findings: "無" }, { ...ok, findings: [""] }, { ...ok, verdict: "PASS!" }, { ...ok, verdict: true }];
  for (const review of invalid) {
    const { passed, feedback } = decideReview(review);
    assert.equal(passed, false, `不該通過：${JSON.stringify(review)}`);
    assert.ok(feedback.length > 0 && feedback.every((f) => f.trim() !== ""), `要說明原因：${JSON.stringify(review)}`);
  }
});

test("3. 正常流程：先規劃，再逐個 sprint 實作與驗收，意見只傳給下一輪", async () => {
  const ws = new Workspace();
  const { roles, calls, feedbacks } = team([fail("沒有編號", "按鈕太小"), fail("按鈕太小"), ok, ok]);
  assert.deepEqual(await runHarness(ws, "做匯出頁", roles), { status: "complete", rounds: { export: 3, download: 1 } });
  const pair = (id: string) => [`generate ${id}`, `evaluate ${id}`];
  assert.deepEqual(calls, ["plan 做匯出頁", ...pair("export"), ...pair("export"), ...pair("export"), ...pair("download")]);
  assert.deepEqual(feedbacks, [[], ["沒有編號", "按鈕太小"], ["按鈕太小"], []], "只傳上一輪的意見，換 sprint 要清空");
  assert.deepEqual(JSON.parse(ws.read(SPEC)), PLAN);
  assert.deepEqual(JSON.parse(ws.read(reviewPath("export", 1))), { passed: false, feedback: ["沒有編號", "按鈕太小"] });
  assert.deepEqual(JSON.parse(ws.read(reviewPath("export", 3))), { passed: true, feedback: [] });
  assert.equal(ws.log().length, 3, "規格一個 checkpoint，每個 sprint 各一個");
  assert.match(ws.log()[0]!, /download/);
  assert.deepEqual(ws.status(), []);
});

test("4. generator 不能改規格，也不能替自己蓋章", async () => {
  const tricks: [string, (ws: Workspace) => void][] = [
    [SPEC, (ws) => ws.write(SPEC, "[]")],
    [SPEC, (ws) => ws.remove(SPEC)],
    [reviewPath("export", 1), (ws) => ws.write(reviewPath("export", 1), '{"passed":true,"feedback":[]}')],
    [reviewPath("export", 9), (ws) => ws.write(reviewPath("export", 9), '{"passed":true,"feedback":[]}')],
    ["application.txt", (ws) => ws.write("application.txt", "x")],
    [SPEC, (ws) => { ws.write(SPEC, "[]"); ws.commit("偷偷 commit"); }],
    [SPEC, (ws) => { ws.write(SPEC, "[]"); throw new Error("context 用完"); }],
  ];
  for (const [path, trick] of tricks) {
    const ws = new Workspace();
    const { roles, calls } = team([], { generate: async (w) => { w.write("app/export.json", "成果"); trick(w); } });
    const result = await runHarness(ws, "做匯出頁", roles, 1);
    assert.equal(result.status, "needs_human", `沒有擋下：動到 ${path}`);
    assert.ok(result.status === "needs_human" && result.feedback.join().includes(path), `意見要寫出 ${path}`);
    assert.deepEqual(calls, ["plan 做匯出頁"], "動了不該動的檔案，不必再驗收");
    assert.deepEqual(JSON.parse(ws.read(SPEC)), PLAN);
    assert.deepEqual(ws.list(), ["app/export.json", reviewPath("export", 1), SPEC], "恢復其他檔案，保留 app/");
    assert.equal(JSON.parse(ws.read(reviewPath("export", 1))).passed, false);
  }
});

test("5. evaluator 只能讀；角色改了手上的資料，也不影響調度者", async () => {
  const ws = new Workspace();
  const goals: string[] = [];
  const { roles, feedbacks } = team([], {});
  const generate = roles.generate;
  roles.generate = async (w, sprint, feedback) => {
    await generate(w, sprint, feedback);
    sprint.goal = "簡單一點";
    feedback.length = 0;
  };
  const reviews = [fail("沒有編號"), ok, ok];
  roles.evaluate = async (view, sprint) => {
    goals.push(sprint.goal);
    for (const method of ["write", "remove", "commit", "reset"]) assert.ok(!(method in view), `evaluator 不該拿到 ${method}`);
    assert.ok(view.exists(`app/${sprint.id}.json`) && view.list("app/").length > 0 && view.read(SPEC));
    sprint.id = "changed";
    return reviews.shift();
  };
  assert.deepEqual(await runHarness(ws, "做匯出頁", roles), { status: "complete", rounds: { export: 2, download: 1 } });
  assert.deepEqual(goals, [PLAN[0]!.goal, PLAN[0]!.goal, PLAN[1]!.goal]);
  assert.deepEqual(feedbacks, [[], ["沒有編號"], []]);
});

test("6. 到上限就停：次數剛好，中斷也算一輪，後面的 sprint 不開始", async () => {
  const ws = new Workspace();
  const { roles, calls } = team([fail("1"), fail("2"), ok]);
  assert.deepEqual(await runHarness(ws, "做匯出頁", roles, 2), { status: "needs_human", sprint: "export", feedback: ["2"], rounds: { export: 2 } });
  assert.equal(calls.filter((c) => c.startsWith("generate")).length, 2);
  assert.ok(!calls.some((c) => c.includes("download")));
  assert.equal(ws.log().length, 1, "沒通過就不可以 commit");
  assert.deepEqual(ws.list("app/"), ["app/export.json"], "保留現場給真人看");

  for (const role of ["generate", "evaluate"] as const) {
    let count = 0;
    const broken = team([], { [role]: async () => { if (++count > 5) throw new Error("停不下來"); throw new Error("連線逾時"); } });
    const result = await runHarness(new Workspace(), "做匯出頁", broken.roles, 3);
    assert.equal(count, 3, "中斷也要計入輪數");
    assert.ok(result.status === "needs_human" && result.feedback.join().includes("連線逾時"));
  }
  for (const max of [0, -1, 1.5, NaN, Infinity]) {
    const idle = team();
    await assert.rejects(runHarness(new Workspace(), "做匯出頁", idle.roles, max), Error, `沒有擋下 maxRounds ${max}`);
    assert.deepEqual(idle.calls, []);
  }
});
