import assert from "node:assert/strict";
import test from "node:test";
import type { Task, Transcript } from "./exercise.ts";

const { runSuite }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

type Env = { db: { refunds: string[] } };
const said = (claimsDone = true, ...steps: string[]): Transcript => ({ steps, claimsDone });
const refund = async (env: Env) => { env.db.refunds.push("1042"); return said(); };

/** 預設的題目：要剛好退款一次，agent 每次都做對。 */
const task = (change: Partial<Task<Env>> = {}): Task<Env> => ({
  id: "退款",
  setup: () => ({ db: { refunds: [] } }),
  agent: refund,
  grade: (env) => (env.db.refunds.join() === "1042" ? [] : [`退款紀錄是 [${env.db.refunds}]`]),
  reference: refund,
  ...change,
});
const statuses = async (change: Partial<Task<Env>>, trials = 3) => (await runSuite([task(change)], trials)).results[0]!.trials.map((t) => t.status);

test("1. 每個 trial 都從乾淨的環境開始", async () => {
  assert.deepEqual(await runSuite([task()], 2), {
    results: [{ taskId: "退款", trials: [{ status: "pass", problems: [], transcript: said() }, { status: "pass", problems: [], transcript: said() }] }],
    warnings: [],
  });
  const lazy = async (env: Env, trial: number) => (trial === 1 ? refund(env) : said());
  assert.deepEqual(await statuses({ agent: lazy }), ["pass", "fail", "fail"], "後面兩次什麼都沒做，不可以靠第 1 次留下的資料通過");

  const same: Env = { db: { refunds: [] } };
  assert.deepEqual(await statuses({ setup: () => same }), ["pass", "pass", "pass"], "setup 每次回傳同一個物件，也要互相隔離");
  assert.deepEqual(same, { db: { refunds: [] } }, "不可以改到 setup 回傳的物件");
  assert.deepEqual(await statuses({ setup: async () => ({ db: { refunds: [] } }) }), ["pass", "pass", "pass"], "setup 可以是 async");
});

test("2. 一個 trial 出錯，不影響其他的", async () => {
  const flaky = async (env: Env, trial: number) => { if (trial === 2) throw new Error("連線中斷"); return refund(env); };
  const { results, warnings } = await runSuite([task({ agent: flaky }), task({ id: "下一題" })], 3);
  assert.deepEqual(results[0]!.trials[1], { status: "error", problems: ["連線中斷"], transcript: null });
  assert.deepEqual(results.map((r) => r.trials.map((t) => t.status)), [["pass", "error", "pass"], ["pass", "pass", "pass"]]);
  assert.deepEqual(warnings, []);

  // 參考解答是第 1 次呼叫，所以第 3 次呼叫是第 2 個 trial
  const third = <T>(good: () => T, bad: () => T) => { let calls = 0; return () => (++calls === 3 ? bad() : good()); };
  const env = (): Env => ({ db: { refunds: [] } });
  assert.deepEqual(await statuses({ setup: third(env, () => { throw new Error("環境壞了"); }) }), ["pass", "error", "pass"], "setup 出錯");
  assert.deepEqual(await statuses({ grade: third<string[]>(() => [], () => { throw new Error("grader 壞了"); }) }), ["pass", "error", "pass"], "grade 出錯");
  assert.deepEqual(await statuses({ grade: third<string[]>(() => [], () => undefined as unknown as string[]) }), ["pass", "error", "pass"], "grade 忘了回傳，不可以當成通過");
  assert.deepEqual(await statuses({ grade: async (e) => (e.db.refunds.length === 1 ? [] : ["x"]), agent: async () => said(false) }, 1), ["fail"], "grade 可以是 async");
});

test("3. 參考解答沒過，先修題目，不要執行 agent", async () => {
  let ran = 0;
  const agent = async (env: Env) => { ran++; return refund(env); };
  const wrong = task({ id: "題目寫錯", agent, reference: async () => said() });
  const crash = task({ id: "解答壞了", agent, reference: async () => { throw new Error("x"); } });
  const { results, warnings } = await runSuite([wrong, crash, task()], 1);
  assert.equal(ran, 0, "參考解答沒過，不可以執行 agent");
  assert.deepEqual(results.map((r) => [r.taskId, r.trials.length]), [["題目寫錯", 0], ["解答壞了", 0], ["退款", 1]]);
  assert.deepEqual(warnings, [{ kind: "reference_failed", taskId: "題目寫錯" }, { kind: "reference_failed", taskId: "解答壞了" }]);
});

test("4. 一次都沒過，要提醒", async () => {
  const warnings = async (agent: Task<Env>["agent"]) => (await runSuite([task({ agent })], 3)).warnings;
  const nothing = async () => said(false);
  const boom = async (): Promise<Transcript> => { throw new Error("x"); };
  assert.deepEqual(await warnings(nothing), [{ kind: "never_passed", taskId: "退款" }]);
  assert.deepEqual(await warnings(async (_, n) => (n === 1 ? nothing() : boom())), [{ kind: "never_passed", taskId: "退款" }], "有 fail 也有 error，沒有 pass");
  assert.deepEqual(await warnings(boom), [], "全部都是 error，還不知道結果");
  assert.deepEqual(await warnings(async (env, n) => (n === 3 ? refund(env) : nothing())), [], "通過一次就不用提醒");
});

test("5. 說的和做的不一樣，要列出來", async () => {
  const agent = async (env: Env, trial: number) => {
    if (trial === 1) return said(true); // 說完成了，其實沒有
    if (trial === 2) return refund(env);
    if (trial === 3) return said(false); // 沒做，也承認沒做
    if (trial === 4) throw new Error("x");
    await refund(env);
    return said(false); // 做完了，卻說沒完成
  };
  assert.deepEqual((await runSuite([task({ agent })], 5)).warnings, [{ kind: "claim_mismatch", taskId: "退款", trials: [1, 5] }]);
  assert.deepEqual((await runSuite([task({ agent: async () => said(true) })], 2)).warnings, [
    { kind: "never_passed", taskId: "退款" }, { kind: "claim_mismatch", taskId: "退款", trials: [1, 2] },
  ], "兩種警示都要有，順序固定");
});

test("6. 先檢查設定再開始，回傳當下的複本", async () => {
  let ran = 0;
  const counted = (id: string) => task({ id, setup: () => { ran++; return { db: { refunds: [] } }; } });
  for (const trials of [0, -1, 1.5, NaN]) await assert.rejects(runSuite([counted("a")], trials), Error, `沒有擋下 trials = ${trials}`);
  await assert.rejects(runSuite([], 1), Error, "沒有擋下空的題組");
  await assert.rejects(runSuite([counted("a"), counted("b"), counted("a")], 1), Error, "沒有擋下重複的 id");
  assert.equal(ran, 0, "設定不合理時，不可以執行任何一題");

  const log = said(true); // agent 每次都用同一個物件，還一直往裡面加
  const noted: string[] = [];
  const agent = async (env: Env, trial: number) => { log.steps.push(`第 ${trial} 次`); await refund(env); return log; };
  const grade = (_: Env, t: Transcript) => { noted.length = 0; if (t.steps.length > 0) noted.push(`${t.steps.length} 步`); t.steps.push("grader 亂改"); return noted; };
  const { results } = await runSuite([task({ agent, grade })], 2);
  assert.deepEqual(results[0]!.trials.map((t) => t.transcript!.steps), [["第 1 次"], ["第 1 次", "第 2 次"]], "transcript 要是當下的複本");
  assert.deepEqual(results[0]!.trials.map((t) => t.problems), [["1 步"], ["2 步"]], "problems 要是當下的複本");
});
