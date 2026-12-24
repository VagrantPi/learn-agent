import assert from "node:assert/strict";
import test from "node:test";
import type { Check, FeedbackEvent, Options, Verdict } from "./exercise.ts";

const { guard, reviewQueue }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const pass: Verdict = { action: "pass" };
/** 依劇本回答的檢查，並記下看過的文字。 */
const check = (name: string, ...script: (Verdict | Error)[]) => {
  const seen: string[] = [];
  const run = (text: string): Verdict => {
    seen.push(text);
    const next = script.length > 1 ? script.shift()! : script[0] ?? pass;
    if (next instanceof Error) throw next;
    return next;
  };
  return { name, run, seen };
};
/** 依劇本回答的模型，並記下每次收到的參數。 */
const model = (...script: (string | Error)[]) => {
  const calls: [string, string | null][] = [];
  const run = async (input: string, feedback: string | null) => {
    calls.push([input, feedback]);
    const next = script[calls.length - 1];
    if (next === undefined) throw new Error("模型呼叫太多次");
    if (next instanceof Error) throw next;
    return next;
  };
  return { run, calls };
};
const run = (m: ReturnType<typeof model>, change: Partial<Options> = {}) => guard({ input: "問題", inputChecks: [], model: m.run, outputChecks: [], maxAttempts: 2, ...change });

test("1. 輸入擋下就停，遮罩後的文字才往下傳", async () => {
  const m = model("回答"), later = check("後面");
  assert.deepEqual(await run(m, { inputChecks: [check("注入", { action: "block", reason: "可疑" }), later] }), { status: "blocked", text: null, modelCalls: 0, reasons: ["注入：可疑"] });
  assert.equal(m.calls.length, 0, "已經擋下，不可以再呼叫模型");
  assert.equal(later.seen.length, 0, "已經擋下，後面的檢查不用跑");

  const second = check("第二關"), out = check("輸出");
  const result = await run(m, { inputChecks: [check("個資", { action: "redact", text: "[卡號]", reason: "已遮罩" }), second], outputChecks: [out] });
  assert.deepEqual(result, { status: "answered", text: "回答", modelCalls: 1, reasons: ["個資：已遮罩"] });
  assert.deepEqual([second.seen, m.calls], [["[卡號]"], [["[卡號]", null]]], "原本的文字不可以再出現");
  assert.deepEqual(out.seen, ["回答"], "輸出檢查看的是模型的回答");
});

test("2. 重試會帶著原因，並且有上限", async () => {
  const m = model("壞的", "好的"), format = check("格式", { action: "retry", reason: "不是 JSON" }, pass), last = check("最後");
  assert.deepEqual(await run(m, { outputChecks: [format, last], maxAttempts: 3 }), { status: "answered", text: "好的", modelCalls: 2, reasons: ["格式：不是 JSON"] });
  assert.deepEqual(m.calls, [["問題", null], ["問題", "不是 JSON"]], "模型要知道上次哪裡錯，輸入維持不變");
  assert.deepEqual(last.seen, ["好的"], "要求重試後，後面的檢查不用跑");

  const stubborn = model("壞一", "壞二", "壞三");
  const failed = await run(stubborn, { outputChecks: [check("格式", { action: "retry", reason: "A" }, { action: "retry", reason: "B" })] });
  assert.deepEqual(failed, { status: "fallback", text: null, modelCalls: 2, reasons: ["格式：A", "格式：B"] }, "次數用完要降級，不可以送出最後一次的壞答案");
  assert.equal(stubborn.calls.length, 2);
});

test("3. 輸出檢查：遮罩後繼續，擋下就不重試", async () => {
  const words = check("禁詞");
  const masked = await run(model("a@b.c"), { outputChecks: [check("個資", { action: "redact", text: "[信箱]", reason: "已遮罩" }), words] });
  assert.deepEqual(masked, { status: "answered", text: "[信箱]", modelCalls: 1, reasons: ["個資：已遮罩"] });
  assert.deepEqual(words.seen, ["[信箱]"], "後面的檢查要看處理過的文字");

  const m = model("有害", "好的");
  assert.deepEqual(await run(m, { outputChecks: [check("安全", { action: "block", reason: "有害" })] }), { status: "fallback", text: null, modelCalls: 1, reasons: ["安全：有害"] });
  assert.equal(m.calls.length, 1);
});

test("4. 檢查自己壞掉時不放行", async () => {
  const weird = { name: "奇怪", run: () => ({ action: "maybe" }) as unknown as Verdict };
  const empty = { name: "空的", run: () => undefined as unknown as Verdict };
  const rejected: Check = { name: "非同步", run: async () => { throw new Error("逾時"); } };
  const broken = check("當掉", new Error("壞了"));
  for (const bad of [weird, empty, rejected, broken]) {
    const m = model("回答", "回答");
    const expected = { status: "fallback", text: null, reasons: [`${bad.name}：檢查失敗`] };
    assert.deepEqual(await run(m, { inputChecks: [bad] }), { ...expected, modelCalls: 0 }, `輸入檢查壞掉卻放行：${bad.name}`);
    assert.equal(m.calls.length, 0);
    assert.deepEqual(await run(m, { outputChecks: [bad] }), { ...expected, modelCalls: 1 }, `輸出檢查壞掉卻放行：${bad.name}`);
  }
  const m = model("回答");
  assert.deepEqual(await run(m, { inputChecks: [check("輸入", { action: "retry", reason: "?" })] }), { status: "fallback", text: null, modelCalls: 0, reasons: ["輸入：檢查失敗"] }, "輸入檢查沒有重試可言");
  const slow: Check = { name: "慢", run: async () => ({ action: "block", reason: "擋" }) };
  assert.equal((await run(m, { inputChecks: [slow] })).status, "blocked", "非同步的檢查要等它做完");
});

test("5. 模型失敗也算一次；參數不合理就報錯", async () => {
  const m = model("壞的", new Error("逾時"), "好的");
  const result = await run(m, { outputChecks: [check("格式", { action: "retry", reason: "太長" }, pass)], maxAttempts: 3 });
  assert.deepEqual(result, { status: "answered", text: "好的", modelCalls: 3, reasons: ["格式：太長", "model：呼叫失敗"] });
  assert.deepEqual(m.calls.map((c) => c[1]), [null, "太長", "太長"], "逾時不代表上次的問題已經修好");
  const down = model(new Error("逾時"), new Error("逾時"), "好的");
  assert.deepEqual(await run(down), { status: "fallback", text: null, modelCalls: 2, reasons: ["model：呼叫失敗", "model：呼叫失敗"] });
  for (const bad of [0, -1, 1.5, NaN, Infinity]) {
    const first = check("輸入"), unused = model("好的");
    await assert.rejects(run(unused, { inputChecks: [first], maxAttempts: bad }), (e: Error) => e.message !== "TODO", `沒有擋下：maxAttempts = ${bad}`);
    assert.equal(first.seen.length + unused.calls.length, 0);
  }
});

test("6. 回饋：算人數不算次數，明說的優先", () => {
  const event = (traceId: string, userId: string, kind: FeedbackEvent["kind"]): FeedbackEvent => Object.freeze({ traceId, userId, kind });
  const events = Object.freeze([
    event("fine", "u1", "accepted"),
    event("noisy", "u1", "regenerated"), event("noisy", "u1", "regenerated"), event("noisy", "u1", "ignored"), event("noisy", "u2", "ignored"),
    event("changed", "u1", "thumbs_down"), event("changed", "u1", "thumbs_up"),
    event("tie1", "u1", "ignored"), event("tie2", "u1", "ignored"),
    event("bad", "u1", "thumbs_up"), event("bad", "u1", "thumbs_down"), event("bad", "u1", "thumbs_down"),
    event("worse", "u1", "thumbs_down"), event("worse", "u2", "regenerated"), event("worse", "u2", "thumbs_up"),
  ]) as FeedbackEvent[];
  assert.deepEqual(reviewQueue(events), [
    { traceId: "worse", explicitDown: 1, implicitDown: 1 },
    { traceId: "bad", explicitDown: 1, implicitDown: 0 },
    { traceId: "noisy", explicitDown: 0, implicitDown: 2 },
    { traceId: "tie1", explicitDown: 0, implicitDown: 1 },
    { traceId: "tie2", explicitDown: 0, implicitDown: 1 },
  ]);
  assert.deepEqual(reviewQueue([event("x", "u1", "thumbs_down"), event("x", "u2", "thumbs_down"), event("y", "u1", "thumbs_down")])[0], { traceId: "x", explicitDown: 2, implicitDown: 0 });
  assert.deepEqual(reviewQueue([]), []);
  assert.throws(() => reviewQueue([event("x", "u1", "shared" as "accepted")]), (e: Error) => e.message !== "TODO", "沒有擋下：看不懂的 kind");
});
