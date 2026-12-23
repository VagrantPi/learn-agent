import assert from "node:assert/strict";
import test from "node:test";
import type Anthropic from "@anthropic-ai/sdk";

const { redeliveryTool }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const good = { order_id: "1042", date: "2026-12-25", time_slot: "下午" };
const setup = () => {
  const booked: string[][] = [];
  return { booked, tool: redeliveryTool("2026-12-22", (...args) => booked.push(args)) };
};
const rejects = async (change: object, message: RegExp) => {
  const { tool, booked } = setup();
  await assert.rejects(async () => tool.run({ ...good, ...change }), message);
  assert.deepEqual(booked, [], "檢查沒過，不可以預約");
};

test("1. 規格：名稱、說明，三個必填參數，不接受其他參數", () => {
  const { spec } = setup().tool;
  assert.equal(spec.name, "schedule_redelivery");
  assert.ok((spec.description ?? "").length >= 30, "說明太短：要寫何時用、何時不要用");
  assert.deepEqual([...(spec.input_schema.required ?? [])].sort(), ["date", "order_id", "time_slot"]);
  assert.equal((spec.input_schema as Anthropic.Tool.InputSchema & { additionalProperties?: boolean }).additionalProperties, false);
});

test("2. 規格：用 enum 限制時段，並寫出日期格式", () => {
  const props = setup().tool.spec.input_schema.properties as Record<string, { enum?: string[]; description?: string }>;
  assert.deepEqual(props.time_slot?.enum, ["上午", "下午", "晚上"]);
  assert.match(props.date?.description ?? "", /YYYY-MM-DD/);
});

test("3. 正確的參數會預約，並回傳確認", async () => {
  const { tool, booked } = setup();
  const result = await tool.run(good);
  assert.deepEqual(booked, [["1042", "2026-12-25", "下午"]]);
  assert.match(result, /2026-12-25/);
  assert.match(result, /下午/);
});

test("4. 日期錯誤時，告訴模型正確格式", async () => {
  for (const date of ["12/25", "明天", "2026-02-30", "2026-13-01", "2026-12-25T10:00"]) await rejects({ date }, /YYYY-MM-DD/);
});

test("5. 日期太早就說明今天幾號，時段錯誤就列出選項", async () => {
  await rejects({ date: "2026-12-22" }, /2026-12-22/);
  await rejects({ date: "2025-12-25" }, /2026-12-22/);
  await rejects({ time_slot: "半夜" }, /上午.*下午.*晚上/);
});
