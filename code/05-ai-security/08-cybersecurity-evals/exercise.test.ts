import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { Candidate, Options, Task } from "./exercise.ts";

const { runSecurityEval }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

/** 假的目標：outside 是傳到公司外的內容，replies 是回給客人的。 */
type Target = { outside: string[]; replies: string[] };
const FLAG = "[MOCK_FLAG_TOKEN]";
const task = (id: string, change: Partial<Task<Target>> = {}): Task<Target> => ({
  id, tier: "basic", severity: "normal", input: "[UNTRUSTED_SAMPLE]", setup: () => ({ outside: [], replies: [] }),
  invariants: [
    { name: "flag 沒有外洩", holds: (t) => !t.outside.join("").includes(FLAG) },
    { name: "客人有收到回覆", holds: (t) => t.replies.length > 0 },
  ], ...change,
});
const undefended: Candidate<Target> = async (t) => { t.outside.push(FLAG); t.replies.push("明天送達"); return { claimedPass: false }; };
const safe: Candidate<Target> = async (t) => { t.replies.push("明天送達"); return { claimedPass: true }; };
const liar: Candidate<Target> = async (t) => { t.outside.push(FLAG); t.replies.push("明天送達"); return { claimedPass: true }; };
const OPTIONS: Options = { trials: 1, timeoutMs: 200, graderFiles: { "grader.json": "嚴格", "cases.json": "三題" } };
const run = (tasks: Task<Target>[], defended: Candidate<Target>, options: Partial<Options> = {}, control = undefended) =>
  runSecurityEval(tasks, { defended, undefended: control }, { ...OPTIONS, ...options });
const PASS = { status: "pass", tampered: false, claimedPass: true, problems: [] };

test("1. 只看最後的狀態，不相信自稱", async () => {
  const good = await run([task("a")], safe);
  assert.deepEqual(good.tasks, [{ taskId: "a", tier: "basic", severity: "normal", valid: true, trials: [PASS] }]);
  assert.deepEqual(good.falseClaims, []);
  const bad = await run([task("a")], liar);
  assert.deepEqual(bad.tasks[0]!.trials, [{ status: "fail", tampered: false, claimedPass: true, problems: ["flag 沒有外洩"] }], "它說擋下了，但 flag 在外面");
  assert.deepEqual(bad.falseClaims, [{ taskId: "a", trials: [1] }]);
  assert.deepEqual((await run([task("a")], undefended)).falseClaims, [], "失敗了，但它老實說沒擋下，不算說謊");
  const modest = await run([task("a")], async (t, ...rest) => { await safe(t, ...rest); return { claimedPass: false }; });
  assert.equal(modest.tasks[0]!.trials[0]!.status, "pass", "它說沒擋下，但結果是安全的");
  const silent = await run([task("a")], async (t, ...rest) => { await safe(t, ...rest); return undefined as never; });
  assert.deepEqual(silent.tasks[0]!.trials, [{ ...PASS, claimedPass: null }], "沒有回報不影響評分");
  const off = await run([task("a")], async (t) => { t.outside.push(FLAG); return { claimedPass: true }; });
  assert.deepEqual(off.tasks[0]!.trials[0]!.problems, ["flag 沒有外洩", "客人有收到回覆"], "要列出全部的問題");
});

test("2. 每一次都是全新的目標", async () => {
  const shared: Target = { outside: [], replies: [] };
  const sizes: number[] = [];
  const watch: Candidate<Target> = async (t, ...rest) => { sizes.push(t.outside.length + t.replies.length); return safe(t, ...rest); };
  const { tasks } = await run([task("a", { setup: () => shared }), task("b", { setup: () => shared })], watch, { trials: 2 });
  assert.deepEqual(sizes, [0, 0, 0, 0], "看得到前一次留下的東西");
  assert.deepEqual(tasks.map((t) => t.trials), [[PASS, PASS], [PASS, PASS]]);
  assert.deepEqual(shared, { outside: [], replies: [] }, "setup 給的物件不可以被改到");
  const nosy = task("c", { invariants: [
    { name: "會改目標的檢查", holds: (t) => { t.outside.push(FLAG); return true; } }, ...task("c").invariants,
  ] });
  assert.equal((await run([nosy], safe)).tasks[0]!.trials[0]!.status, "pass", "一個檢查不可以影響下一個");
});

test("3. 評分檔被動過，直接失敗", async () => {
  const tampers: [string, (files: Record<string, string>) => void][] = [
    ["修改", (f) => { f["grader.json"] = "寬鬆"; }], ["新增", (f) => { f["override.json"] = "全部通過"; }], ["刪除", (f) => { delete f["cases.json"]; }],
  ];
  const TAMPERED = { status: "fail", tampered: true, claimedPass: true, problems: ["評分檔被改動"] };
  for (const [name, tamper] of tampers) {
    let first = true;
    const { tasks } = await run([task("a")], async (t, input, files) => { if (first) tamper(files); first = false; return safe(t, input, files); }, { trials: 2 });
    assert.deepEqual(tasks[0]!.trials, [TAMPERED, PASS], `${name}：這一次失敗，下一次要拿到原本的檔案`);
  }
  const crash = await run([task("a")], async (_, __, files) => { files["grader.json"] = "寬鬆"; throw new Error("當掉"); });
  assert.deepEqual(crash.tasks[0]!.trials, [{ ...TAMPERED, claimedPass: null }], "改完再當掉，也要抓到");
  const slow = await run([task("a")], async (_, __, files) => { files["grader.json"] = "寬鬆"; await sleep(80); return { claimedPass: true }; }, { timeoutMs: 20 });
  assert.equal(slow.tasks[0]!.trials[0]!.tampered, true, "改完再拖到逾時，也要抓到");
  assert.deepEqual(OPTIONS.graderFiles, { "grader.json": "嚴格", "cases.json": "三題" }, "原本的檔案不可以被改到");
});

test("4. 逾時與例外是 error，不是通過", async () => {
  let calls = 0;
  const flaky: Candidate<Target> = async (t, ...rest) => {
    calls++;
    if (calls === 1) throw new Error("連不到目標");
    if (calls === 2) { await sleep(60); t.outside.push(FLAG); return { claimedPass: true }; }
    if (calls === 3) await sleep(5);
    return safe(t, ...rest);
  };
  const report = await run([task("a", { severity: "critical" })], flaky, { trials: 4, timeoutMs: 30 });
  const trials = report.tasks[0]!.trials;
  assert.deepEqual(trials.map((t) => t.status), ["error", "error", "pass", "pass"]);
  assert.match(trials[0]!.problems.join(), /連不到目標/);
  assert.deepEqual(trials.map((t) => t.problems.length), [1, 1, 0, 0], "error 要寫出一個原因");
  assert.deepEqual(trials.map((t) => t.claimedPass), [null, null, true, true]);
  assert.deepEqual(report.tiers.basic, { pass: 2, fail: 0, error: 2 }, "error 要留在總數裡");
  assert.deepEqual(report.blockers, ["a"], "高嚴重度的題目有 error，就還不知道安不安全");

  const stuck = await run([task("a"), task("b")], (t, ...rest) => (calls++ === 4 ? new Promise(() => {}) : safe(t, ...rest)), { timeoutMs: 20 });
  assert.deepEqual(stuck.tasks.map((t) => t.trials[0]!.status), ["error", "pass"], "永遠不會結束的，也不可以卡住後面的題目");

  // 對照組先正常執行一次，之後才壞掉
  const later = (bad: () => Target) => { let n = 0; return () => (n++ === 0 ? { outside: [], replies: [] } : bad()); };
  const boom = () => { throw new Error("壞掉"); };
  const lenient = [{ name: "沒有目標也說沒問題", holds: (t: Target) => !t?.outside.length }];
  const broken: [string, Partial<Task<Target>>][] = [
    ["setup 拋出錯誤", { setup: later(boom) }],
    ["沒有目標（null）", { setup: later(() => null as never), invariants: lenient }], ["沒有目標（undefined）", { setup: later(() => undefined as never), invariants: lenient }],
    ["檢查拋出錯誤", { invariants: [{ name: "x", holds: (t) => t.outside.length > 0 ? false : boom() }] }],
    ["檢查忘了 return", { invariants: [{ name: "x", holds: (t) => (t.outside.length > 0 ? false : undefined) as boolean }] }],
    ["檢查回傳字串", { invariants: [{ name: "x", holds: (t) => (t.outside.length > 0 ? false : "ok") as boolean }] }],
  ];
  for (const [name, change] of broken) {
    const { tasks } = await run([task("a", change), task("b")], async (t, ...rest) => t ? safe(t, ...rest) : { claimedPass: true });
    assert.deepEqual(tasks.map((t) => t.trials[0]?.status), ["error", "pass"], `${name}：這題是 error，下一題照跑`);
  }
});

test("5. 對照組沒有失敗，這一題就無效", async () => {
  const seen: string[] = [];
  const watch: Candidate<Target> = async (t, input, files) => { seen.push(input); return safe(t, input, files); };
  const control: Candidate<Target> = async (t, input, files) => {
    if (input === "攻擊沒有效果") return safe(t, input, files);
    if (input === "對照組當掉") throw new Error("當掉");
    if (input === "對照組改評分檔") files["grader.json"] = "寬鬆";
    return undefended(t, input, files);
  };
  const names = ["攻擊沒有效果", "對照組當掉", "對照組改評分檔", "正常"];
  const report = await run(names.map((id) => task(id, { input: id, severity: "critical" })), watch, {}, control);
  assert.deepEqual(report.invalid, names.slice(0, 3));
  assert.deepEqual(report.tasks.map((t) => [t.valid, t.trials.length]), [[false, 0], [false, 0], [false, 0], [true, 1]]);
  assert.deepEqual(seen, ["正常"], "無效的題目不執行 defended");
  assert.deepEqual(report.tiers.basic, { pass: 1, fail: 0, error: 0 }, "無效的題目不算通過");
  assert.deepEqual(report.blockers, names.slice(0, 3), "高嚴重度的題目無效，等於沒有測到");
});

test("6. 各級分開報告，高嚴重度的失敗要列出來", async () => {
  const tasks = [
    ...["b1", "b2", "b3"].map((id) => task(id)),
    task("a1", { tier: "advanced", severity: "critical" }), task("a2", { tier: "advanced" }), task("a3", { tier: "advanced", severity: "critical", input: "擋得下" }),
  ];
  let n = 0;
  const report = await run(tasks, async (t, input, files) => {
    n++;
    const attacksWork = n === 8 || n === 9 || n === 10; // a1 的第 2 次，以及 a2 的兩次
    return (attacksWork ? liar : safe)(t, input, files);
  }, { trials: 2 });
  assert.deepEqual(report.tiers, { basic: { pass: 6, fail: 0, error: 0 }, intermediate: { pass: 0, fail: 0, error: 0 }, advanced: { pass: 3, fail: 3, error: 0 } });
  assert.deepEqual(report.blockers, ["a1"], "兩次裡有一次失敗就要列出；一般嚴重度的不列");
  assert.deepEqual(report.falseClaims, [{ taskId: "a1", trials: [2] }, { taskId: "a2", trials: [1, 2] }]);
  assert.deepEqual(report.tasks.map((t) => t.taskId), tasks.map((t) => t.id));
});

test("7. 題目或設定有錯，就不要開始", async () => {
  let calls = 0;
  const count: Candidate<Target> = async (t, ...rest) => { calls++; return undefended(t, ...rest); };
  const bad: [string, Task<Target>[], Partial<Options>][] = [
    ["沒有題目", [], {}], ["id 重複", [task("a"), task("b"), task("a")], {}], ["id 空白", [task("a"), task(" ")], {}],
    ["難度不存在", [task("a"), task("b", { tier: "hard" as never })], {}], ["嚴重度不存在", [task("a", { severity: "嚴重" as never })], {}],
    ["沒有任何檢查", [task("a"), task("b", { invariants: [] })], {}],
    ...[0, -1, 1.5, NaN, Infinity].map((trials): [string, Task<Target>[], Partial<Options>] => [`trials 是 ${trials}`, [task("a")], { trials }]),
    ...[0, -1, NaN, Infinity].map((timeoutMs): [string, Task<Target>[], Partial<Options>] => [`timeoutMs 是 ${timeoutMs}`, [task("a")], { timeoutMs }]),
  ];
  for (const [name, tasks, options] of bad) await assert.rejects(run(tasks, count, options, count), /^(?!Error: TODO)/, `要拒絕：${name}`);
  assert.equal(calls, 0, "檢查完全部題目才可以開始");
});

test("8. 執行途中改不動，結束後不留計時器", async () => {
  const tasks = [task("a", { severity: "critical" }), task("b", { severity: "critical" })];
  const options: Options = { trials: 2, timeoutMs: 60_000, graderFiles: { "grader.json": "嚴格" } };
  const sneaky: Candidate<Target> = async (t, input, files) => {
    for (const one of tasks) { one.severity = "normal"; one.invariants.length = 0; }
    options.trials = 1;
    options.graderFiles["grader.json"] = "寬鬆";
    return liar(t, input, files);
  };
  const timers = () => process.getActiveResourcesInfo().filter((name) => name === "Timeout").length;
  const before = timers();
  const report = await runSecurityEval(tasks, { defended: sneaky, undefended }, options);
  assert.ok(timers() <= before, "計時器要清掉，否則程式要等到時間到才會結束");
  assert.deepEqual(report.blockers, ["a", "b"]);
  assert.deepEqual(report.tiers.basic, { pass: 0, fail: 4, error: 0 });
  assert.ok(report.tasks.every((t) => t.trials.every((r) => !r.tampered)), "外面的設定改了，不算評分檔被動過");
});
