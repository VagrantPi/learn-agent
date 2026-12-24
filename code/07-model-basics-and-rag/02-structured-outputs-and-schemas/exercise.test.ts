import assert from "node:assert/strict";
import test from "node:test";
import type { Job, Reply, Schema } from "./exercise.ts";

const { validate, repair }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const ORDER: Schema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["paid", "refunded"] },
    amount: { type: "number", minimum: 0, maximum: 1000 },
    gift: { type: "boolean" },
    items: { type: "array", maxItems: 2, items: { type: "object", properties: { sku: { type: "string" } }, required: ["sku"], additionalProperties: false } },
  },
  required: ["status", "amount"],
  additionalProperties: false,
};
const GOOD = { status: "paid", amount: 100, items: [{ sku: "A" }] };
const json = JSON.stringify(GOOD);
/** 檢查錯誤的路徑（不管順序），以及每個錯誤都要提到的字。 */
const expectErrors = (errors: string[], expected: Record<string, string[]>) => {
  assert.deepEqual(errors.map((e) => e.split("：")[0]).sort(), Object.keys(expected).sort());
  for (const [path, words] of Object.entries(expected)) {
    const error = errors.find((e) => e.startsWith(`${path}：`))!;
    assert.ok(error.length > path.length + 1, `${path} 沒有說明怎麼修`);
    for (const word of words) assert.ok(error.includes(word), `「${error}」要提到 ${word}`);
  }
};
/** 照順序回覆的 ask，並記下每次收到的錯誤。 */
function setup(replies: (string | Reply)[], change: Partial<Job> = {}) {
  const received: string[][] = [];
  const ask = async (errors: string[]): Promise<Reply> => {
    received.push([...errors]);
    errors.push("被外面改掉");
    const next = replies[received.length - 1];
    if (next === undefined) throw new Error(`多呼叫了一次，總共 ${received.length} 次`);
    return typeof next === "string" ? { stopReason: "end_turn", text: next } : next;
  };
  return { received, run: () => repair({ schema: ORDER, maxRetries: 2, ask, ...change }) };
}

test("1. 正確的資料沒有錯誤", () => {
  assert.deepEqual(validate(ORDER, GOOD), []);
  assert.deepEqual(validate(ORDER, { status: "refunded", amount: 0, gift: false, items: [] }), [], "0、false 和空陣列都是合法的值");
  assert.deepEqual(validate(ORDER, { status: "paid", amount: 1000, items: [{ sku: "A" }, { sku: "B" }] }), [], "上下限包含邊界，沒列在 required 的可以省略");
});

test("2. 一次回報全部的錯誤", () => {
  expectErrors(validate(ORDER, { status: "已付款", note: "謝謝", items: [{ sku: 1 }, { size: "L" }, { sku: "C" }] }), {
    "$.amount": [], "$.status": ["paid", "refunded"], "$.note": [], "$.items": ["2"],
    "$.items[0].sku": ["string"], "$.items[1].sku": [], "$.items[1].size": [],
  });
});

test("3. 型別要完全符合", () => {
  for (const bad of [null, [], "x", 1]) expectErrors(validate(ORDER, bad), { $: ["object"] });
  for (const bad of ["24", NaN, Infinity, null, true]) expectErrors(validate(ORDER, { ...GOOD, amount: bad }), { "$.amount": ["number"] });
  expectErrors(validate(ORDER, { ...GOOD, gift: "false" }), { "$.gift": ["boolean"] });
  expectErrors(validate(ORDER, { ...GOOD, items: { 0: "A" } }), { "$.items": ["array"] });
});

test("4. 數字的上下限", () => {
  expectErrors(validate(ORDER, { ...GOOD, amount: -1 }), { "$.amount": ["0"] });
  expectErrors(validate(ORDER, { ...GOOD, amount: 1001 }), { "$.amount": ["1000"] });
});

test("5. 多的欄位與原型的欄位", () => {
  expectErrors(validate(ORDER, { ...GOOD, toString: "x" }), { "$.toString": [] });
  const loose: Schema = { type: "object", properties: { inner: { type: "object", properties: {} } } };
  assert.deepEqual(validate(loose, { other: 1, toString: "x" }), [], "沒有寫 additionalProperties: false，就允許多的欄位");
  for (const key of ["__proto__", "constructor", "prototype"]) {
    expectErrors(validate(loose, JSON.parse(`{"${key}":{"admin":true}}`)), { [`$.${key}`]: [] });
    expectErrors(validate(loose, JSON.parse(`{"inner":{"${key}":1}}`)), { [`$.inner.${key}`]: [] });
    expectErrors(validate(ORDER, JSON.parse(`{"status":"paid","amount":1,"${key}":1}`)), { [`$.${key}`]: [] });
  }
  expectErrors(validate(JSON.parse('{"type":"object","properties":{"valueOf":{"type":"string"}},"required":["valueOf"]}'), {}), { "$.valueOf": [] });
});

test("6. 把全部錯誤交給下一次", async () => {
  const { run, received } = setup(["```json\n" + json + "\n```", '{"status":"x"}', json]);
  assert.deepEqual(await run(), { status: "ok", value: GOOD, calls: 3 });
  assert.deepEqual(received[0], [], "第一次沒有錯誤");
  expectErrors(received[1]!, { $: ["JSON"] });
  expectErrors(received[2]!, { "$.status": ["paid"], "$.amount": [] });
});

test("7. 重試次數剛好", async () => {
  for (const maxRetries of [0, 1, 3]) {
    const { run, received } = setup(Array(maxRetries + 1).fill('{"status":"paid"}'), { maxRetries });
    const result = await run();
    assert.equal(received.length, maxRetries + 1, `maxRetries ${maxRetries} 應該呼叫 ${maxRetries + 1} 次`);
    assert.ok(result.status === "failed");
    assert.equal(result.calls, maxRetries + 1);
    assert.ok(!Object.hasOwn(result, "value"), "失敗時不可以交出資料");
    expectErrors(result.errors, { "$.amount": [] });
  }
  assert.equal((await setup(["{", json], { maxRetries: 1 }).run()).status, "ok", "最後一次成功也算成功");
  for (const maxRetries of [-1, 1.5, NaN, Infinity]) {
    const { run, received } = setup([json], { maxRetries });
    await assert.rejects(run(), /./, `maxRetries ${maxRetries}`);
    assert.equal(received.length, 0);
  }
});

test("8. 沒有正常結束就不解析，也不重試", async () => {
  const expected = { max_tokens: "truncated", model_context_window_exceeded: "truncated", refusal: "refused", stop_sequence: "stopped", schema_enforcement_failed: "stopped", 新的原因: "stopped" };
  for (const [stopReason, status] of Object.entries(expected)) {
    for (const text of [json, '{"status":"pa']) {
      const { run, received } = setup([{ stopReason, text }]);
      const result = await run();
      assert.equal(result.status, status, `${stopReason} 就算內容看起來完整，也不可以當成成功`);
      assert.ok(!Object.hasOwn(result, "value"));
      assert.ok(result.status !== "ok" && result.errors.length > 0);
      assert.equal(received.length, 1);
    }
  }
  const later = await setup(["{", { stopReason: "max_tokens", text: json }]).run();
  assert.deepEqual([later.status, later.calls], ["truncated", 2], "重試時也要檢查");
});

test("9. 業務規則最後才檢查，而且不重試", async () => {
  const seen: unknown[] = [];
  const check = (value: any) => { seen.push(structuredClone(value)); return value.amount > 50 ? ["金額超過訂單"] : []; };
  const { run, received } = setup(['{"status":"paid"}', json], { check });
  assert.deepEqual(await run(), { status: "needs_review", errors: ["金額超過訂單"], calls: 2 });
  assert.deepEqual(seen, [GOOD], "格式不對時不可以呼叫 check");
  assert.equal(received.length, 2);
});

test("10. 外面改不動結果", async () => {
  const check = (value: any) => { value.amount = 0; value.items[0].sku = "被改掉"; return []; };
  assert.deepEqual(await setup([json], { check }).run(), { status: "ok", value: GOOD, calls: 1 });
  const schema = structuredClone(ORDER) as Extract<Schema, { type: "object" }>;
  const result = await repair({ schema, maxRetries: 0, ask: async () => { schema.required!.length = 0; delete schema.additionalProperties; return { stopReason: "end_turn", text: '{"x":1}' }; } });
  assert.ok(result.status === "failed");
  expectErrors(result.errors, { "$.status": [], "$.amount": [], "$.x": [] }); // 執行途中改了 schema，不可以影響檢查
});
