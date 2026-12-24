import assert from "node:assert/strict";
import test from "node:test";
import { coding, conversational, demo, research, runTask } from "./main.ts";

const passed = (isolated: boolean) => demo(isolated).map((r) => r.trials.map((t) => t.passed));

test("每次都用全新的環境：抓得到什麼都沒做的那一次", () => {
  assert.deepEqual(passed(true), [[true, false, true], [true, true, true], [true, true, false]]);
});

test("共用環境：沒做事的變成通過，做對的變成失敗", () => {
  const [code, chat] = passed(false);
  assert.deepEqual(code, [true, true, true]); // 假的通過：第 1 次已經改好了
  assert.deepEqual(chat, [true, false, false]); // 假的失敗：前面的退款還在
});

test("coding：修好舊的，也不能弄壞原本會過的", () => {
  const broken = { ...coding, agent: (repo: { files: Record<string, string> }) => {
    repo.files["discount.json"] = '{ "operator": ">=", "threshold": 0, "rate": 0.9 }';
    return { steps: [], reply: "已修正。" };
  } };
  assert.deepEqual(runTask(broken, 1, true)[0]!.problems, ["原本通過的測試壞了"]);
});

test("conversational：狀態正確，但沒有回應客人，還是不通過", () => {
  const cold = { ...conversational, agent: (desk: { refunds: string[] }) => { desk.refunds.push("1042"); return { steps: [], reply: "退了。" }; } };
  assert.deepEqual(runTask(cold, 1, true)[0]!.problems, ["沒有回應客人的處境"]);
});

test("research：分別檢查依據、來源與完整度", () => {
  const sloppy: typeof research = { ...research, agent: (library) => {
    library.report = [{ claim: "營收 15,000 萬元", source: "論壇", quote: "15,000 萬元" }, { claim: "營收成長 20%", source: "年報", quote: "成長 20%" }];
    return { steps: [], reply: "" };
  } };
  assert.deepEqual(runTask(sloppy, 1, true)[0]!.problems, ["沒有依據：營收成長 20%", "來源不可靠：論壇", "漏了重點：12,000"]);
});
