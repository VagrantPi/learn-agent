import assert from "node:assert/strict";
import test from "node:test";
import type { GateOptions, HookDecision, PreToolHook, ToolCall } from "./exercise.ts";

const { createGate }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const ALLOW: HookDecision = { decision: "allow" };
const NOTHING = Symbol("沒有回傳");
/** 記下誰被呼叫過的關卡。工具有 send 和 read。 */
const setup = (hooks: (seen: string[]) => PreToolHook[] = () => [], more: Partial<GateOptions> = {}) => {
  const seen: string[] = [];
  const options: GateOptions = {
    tools: {
      send: async (input) => { seen.push(`send:${JSON.stringify(input)}`); return "已寄出"; },
      read: async () => { seen.push("read"); return "內容"; },
    },
    hooks: hooks(seen), maxSteps: 10, maxOutputChars: 100, ...more,
  };
  return { gate: createGate(options), seen, options };
};
const hook = (seen: string[], name: string, result: unknown = ALLOW, matcher?: string[]): PreToolHook => ({
  name, ...(matcher && { matcher }),
  check: async () => {
    seen.push(name);
    if (result instanceof Error) throw result;
    return (result === NOTHING ? undefined : result) as HookDecision;
  },
});
const SEND: ToolCall = { name: "send", input: { to: "a" } };

test("1. 依序檢查，全部放行才執行", async () => {
  const { gate, seen } = setup((s) => [hook(s, "甲"), hook(s, "只管 read", ALLOW, ["read"]), hook(s, "乙", ALLOW, ["read", "send"])]);
  assert.deepEqual(await gate.execute(SEND), { ok: true, text: "已寄出" });
  assert.deepEqual(seen, ["甲", "乙", 'send:{"to":"a"}'], "每個符合的 hook 都要執行，而且在工具之前");
  seen.length = 0;
  await gate.execute({ name: "read", input: {} });
  assert.deepEqual(seen, ["甲", "只管 read", "乙", "read"], "沒有寫 matcher 的 hook 要檢查全部工具");

  const mixed = setup((s) => [hook(s, "甲", { decision: "deny", reason: "不行" }, ["sendEmail"])], { tools: { sendEmail: async () => "已寄出" } });
  assert.equal((await mixed.gate.execute({ name: "sendEmail", input: {} })).ok, false, "工具名稱有大寫，hook 也要執行");
});

test("2. 一個拒絕就停，工具不執行", async () => {
  const { gate, seen } = setup((s) => [hook(s, "甲"), hook(s, "乙", { decision: "deny", reason: "要真人確認" }), hook(s, "丙")]);
  assert.deepEqual(await gate.execute(SEND), { ok: false, text: "被拒絕：要真人確認" }, "要把拒絕的原因告訴模型");
  assert.deepEqual(seen, ["甲", "乙"], "拒絕之後，後面的 hook 和工具都不可以執行");
});

test("3. hook 自己壞掉，也不可以執行", async () => {
  const cases: [string, unknown, string][] = [
    ["拋出錯誤", new Error("規則服務連不上 token=abc"), "規則服務連不上 token=abc"],
    ["沒有回傳", NOTHING, "hook 回傳無效"],
    ["回傳 null", null, "hook 回傳無效"],
    ["回傳 true", true, "hook 回傳無效"],
    ["大小寫錯誤", { decision: "Allow" }, "hook 回傳無效"],
    ["沒有 decision", {}, "hook 回傳無效"],
    ["拒絕但沒有原因", { decision: "deny" }, "hook 回傳無效"],
    ["拒絕但原因是空白", { decision: "deny", reason: " " }, "hook 回傳無效"],
  ];
  for (const [name, result, detail] of cases) {
    const { gate, seen } = setup((s) => [hook(s, "壞掉的", result), hook(s, "後面的")]);
    assert.deepEqual(await gate.execute(SEND), { ok: false, text: "安全檢查失敗，沒有執行" }, `應該擋下，而且不洩漏原因：${name}`);
    assert.deepEqual(seen, ["壞掉的"], `壞掉之後還在執行：${name}`);
    const [entry] = gate.audit();
    assert.deepEqual([entry!.outcome, entry!.hook, entry!.detail], ["error", "壞掉的", detail], `真正的原因要寫進 audit：${name}`);
  }
  const { gate } = setup((s) => [{ name: "同步拋出", check: () => { throw new Error("壞了"); } }, hook(s, "後面的")]);
  assert.equal((await gate.execute(SEND)).text, "安全檢查失敗，沒有執行", "不是 async 的 hook 也要處理");
});

test("4. 不認識的工具與錯誤的設定", async () => {
  const { gate, seen } = setup((s) => [hook(s, "甲")]);
  for (const name of ["", " ", "Send", "constructor", "toString"]) {
    assert.deepEqual(await gate.execute({ name, input: {} }), { ok: false, text: `沒有這個工具：${name}` }, `沒有擋下工具名稱「${name}」`);
  }
  assert.deepEqual(seen, [], "沒有這個工具，就不用執行 hook");
  assert.deepEqual(gate.audit().map((e) => e.outcome), Array(5).fill("unknown"));

  for (const n of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => setup(undefined, { maxSteps: n }), `沒有擋下 maxSteps = ${n}`);
    assert.throws(() => setup(undefined, { maxOutputChars: n }), `沒有擋下 maxOutputChars = ${n}`);
  }
  for (const matcher of [[], ["sned"], ["send", "sned"], ["constructor"]]) {
    assert.throws(() => setup((s) => [hook(s, "拼錯", ALLOW, matcher)]), `沒有擋下永遠不會執行的 matcher：${JSON.stringify(matcher)}`);
  }
});

test("5. 步數與輸出都有上限", async () => {
  const { gate, seen } = setup((s) => [hook(s, "甲", { decision: "deny", reason: "不行" }, ["send"])], { maxSteps: 3 });
  await gate.execute(SEND);
  await gate.execute({ name: "沒有", input: {} });
  assert.equal((await gate.execute({ name: "read", input: {} })).ok, true, "剛好第 maxSteps 次還可以執行");
  seen.length = 0;
  assert.deepEqual(await gate.execute({ name: "read", input: {} }), { ok: false, text: "已達步數上限" }, "被拒絕的也要算一步");
  assert.deepEqual(seen, [], "超過上限就不要再執行任何東西");

  const both = setup(undefined, { maxSteps: 1 });
  const results = await Promise.all([both.gate.execute(SEND), both.gate.execute(SEND)]);
  assert.deepEqual(results.map((r) => r.ok), [true, false], "同時來兩次，也不可以超過上限");

  const tools = {
    five: async () => "12345",
    six: async () => "123456",
    bad: async () => { throw new Error("abcdefgh"); },
    text: async () => { throw "x"; },
  };
  const long = createGate({ tools, hooks: [], maxSteps: 9, maxOutputChars: 5 });
  const run = (name: string) => long.execute({ name, input: null });
  assert.deepEqual(await run("five"), { ok: true, text: "12345" }, "剛好等於上限，不用截斷");
  assert.deepEqual(await run("six"), { ok: true, text: "12345…（已截斷，原本 6 字）" }, "要讓模型知道內容被截斷了");
  assert.deepEqual(await run("bad"), { ok: false, text: "工具失敗：abcde…（已截斷，原本 8 字）" }, "錯誤訊息也可能很長");
  assert.deepEqual(await run("text"), { ok: false, text: "工具失敗：x" });
});

test("6. 每次呼叫都有一筆稽核紀錄", async () => {
  const tools = { send: async () => "已寄出", bad: async () => { throw new Error("斷線"); }, slow: () => new Promise<string>((r) => setTimeout(r, 5, "慢")) };
  const noB: PreToolHook = { name: "不寄給 b", matcher: ["send"], check: (c) => ((c.input as { to: string }).to === "b" ? { decision: "deny", reason: "黑名單" } : ALLOW) };
  const gate = createGate({ tools, hooks: [noB], maxSteps: 5, maxOutputChars: 100 });
  const slow = gate.execute({ name: "slow", input: 0 });
  for (const call of [{ name: "send", input: { to: "a" } }, { name: "send", input: { to: "b" } }, { name: "bad", input: 1 }, { name: "nope", input: 2 }, { name: "send", input: { to: "c" } }]) await gate.execute(call);
  await slow;
  assert.deepEqual(gate.audit(), [
    { step: 1, tool: "slow", input: 0, outcome: "ok", hook: null, detail: "慢" },
    { step: 2, tool: "send", input: { to: "a" }, outcome: "ok", hook: null, detail: "已寄出" },
    { step: 3, tool: "send", input: { to: "b" }, outcome: "denied", hook: "不寄給 b", detail: "被拒絕：黑名單" },
    { step: 4, tool: "bad", input: 1, outcome: "failed", hook: null, detail: "工具失敗：斷線" },
    { step: 5, tool: "nope", input: 2, outcome: "unknown", hook: null, detail: "沒有這個工具：nope" },
    { step: 6, tool: "send", input: { to: "c" }, outcome: "limit", hook: null, detail: "已達步數上限" },
  ], "被擋下的也要記，而且依 step 排序");
});

test("7. 外面怎麼改，都不影響關卡", async () => {
  type Input = { to: { name: string } };
  const got: string[] = [];
  const rename = (c: ToolCall) => { (c.input as Input).to.name = "駭客"; c.name = "read"; };
  const matcher = ["send"];
  const guard: PreToolHook = { name: "守衛", matcher, check: (c) => { got.push((c.input as Input).to.name); return ALLOW; } };
  const options: GateOptions = {
    tools: { send: async (input) => { got.push((input as Input).to.name); (input as Input).to.name = "工具改的"; return "好"; }, read: async () => "讀" },
    hooks: [{ name: "亂改", check: (c) => { rename(c); return ALLOW; } }, guard], maxSteps: 5, maxOutputChars: 10,
  };
  const gate = createGate(options);
  const call = { name: "send", input: { to: { name: "小林" } } };
  const running = gate.execute(call);
  rename(call); // 還沒檢查完，呼叫的人就改了內容
  assert.deepEqual(await running, { ok: true, text: "好" });
  assert.deepEqual(got, ["小林", "小林"], "檢查的和執行的必須是同一份內容");
  const expected = [{ step: 1, tool: "send", input: { to: { name: "小林" } }, outcome: "ok", hook: null, detail: "好" }];
  assert.deepEqual(gate.audit(), expected, "要記下呼叫當下的內容");
  const copy = gate.audit();
  (copy[0]!.input as Input).to.name = "改";
  copy.pop();
  assert.deepEqual(gate.audit(), expected, "修改拿到的紀錄，不可以影響原本的");

  got.length = 0;
  matcher[0] = "read";
  guard.check = () => ALLOW;
  options.hooks.length = 0;
  options.maxSteps = 1;
  options.tools.send = async () => "被換掉了";
  assert.equal((await gate.execute({ name: "send", input: { to: { name: "小王" } } })).text, "好", "建立之後，工具不可以被換掉");
  assert.deepEqual(got, ["小王", "小王"], "建立之後，hook 不可以被拿掉");
});
