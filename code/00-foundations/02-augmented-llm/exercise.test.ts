import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { answer } from "./main.ts";

const { rememberTool, notesBlock }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

test("1. 規格讓模型看得懂：名稱、說明、必填參數", () => {
  const { spec } = rememberTool([]);
  assert.equal(spec.name, "remember");
  assert.ok(spec.description, "要寫 description，模型靠它判斷何時使用");
  assert.deepEqual(spec.input_schema.required, ["note"]);
});

test("2. 模型呼叫後，筆記被存下來，結果也送回模型", async () => {
  const notes: string[] = [];
  const llm = fakeLlm({ tool: "remember", input: { note: "習慣超商取貨" } }, "好的。");
  await answer(llm, [], "我都用超商取貨", [rememberTool(notes)]);
  assert.deepEqual(notes, ["習慣超商取貨"]);
  assert.match(JSON.stringify(llm.requests[1]!.messages.at(-1)), /已記住/);
});

test("3. 參數錯誤時不存，並把錯誤告訴模型", async () => {
  const notes: string[] = [];
  const llm = fakeLlm({ tool: "remember", input: {} }, "抱歉。");
  await answer(llm, [], "嗨", [rememberTool(notes)]);
  assert.deepEqual(notes, []);
  assert.match(JSON.stringify(llm.requests[1]!.messages.at(-1)), /"is_error":true/);
});

test("4. 筆記能放進下一段新對話", () => {
  assert.equal(notesBlock([]), "");
  assert.equal(notesBlock(["習慣超商取貨", "吃素"]), "已知的客人資訊：\n- 習慣超商取貨\n- 吃素");
});
