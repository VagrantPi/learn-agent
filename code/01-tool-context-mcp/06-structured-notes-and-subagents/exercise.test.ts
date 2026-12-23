import assert from "node:assert/strict";
import test from "node:test";
import type { AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import type { Project } from "./exercise.ts";
import type { Disk } from "./main.ts";

const { openNotes, runProject, runSubagent }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const search: AgentTool = {
  spec: { name: "search", description: "搜尋", input_schema: { type: "object", properties: {} } },
  run: () => "原始雜訊 ".repeat(300),
};
const look = { tool: "search", input: {} };
const questions = [
  { id: "db", question: "資料庫有沒有異常？" },
  { id: "deploy", question: "當天部署了什麼？" },
  { id: "traffic", question: "流量有沒有增加？" },
];
const project = (disk: Disk, sub: Project["sub"], lead: Project["lead"], maxRuns = 10): Project =>
  ({ goal: "找出逾時的原因", questions, disk, lead, sub, tools: [search], maxSummaryTokens: 50, maxRuns });

test("1. 筆記立刻寫到 disk，同一個 id 會覆蓋，重新打開也讀得到", () => {
  const disk: Disk = new Map();
  const notes = openNotes(disk);
  assert.deepEqual(notes.all(), []);
  notes.save({ id: "a", status: "failed", text: "逾時" });
  notes.save({ id: "b", status: "done", text: "正常" });
  notes.save({ id: "a", status: "done", text: "找到了" });
  const expected = [{ id: "a", status: "done", text: "找到了" }, { id: "b", status: "done", text: "正常" }];
  assert.deepEqual(openNotes(new Map(disk)).all(), expected);
  openNotes(disk).save({ id: "c", status: "done", text: "另一個 session 寫的" });
  assert.equal(notes.all().length, 3, "all 要從 disk 讀取");
});

test("2. sub-agent 從乾淨的 context 開始，太長或沒做完都要報錯", async () => {
  const llm = fakeLlm(look, "連線池已滿。");
  assert.equal(await runSubagent(llm, [search], "資料庫有沒有異常？", 50), "連線池已滿。");
  assert.deepEqual(llm.requests[0]!.messages, [{ role: "user", content: "資料庫有沒有異常？" }]);
  await assert.rejects(runSubagent(fakeLlm("長".repeat(80)), [search], "？", 50), /(?=.*80)(?=.*50)/);
  await assert.rejects(runSubagent(fakeLlm(...Array.from({ length: 30 }, () => look)), [search], "？", 50), Error);
});

test("3. 全部完成後，lead 只看到結論，看不到搜尋的雜訊", async () => {
  const sub = fakeLlm(look, "連線池已滿。", look, look, "worker 增加到 16。", look, "流量持平。");
  const lead = fakeLlm("連線池太小。");
  assert.deepEqual(await runProject(project(new Map(), sub, lead)), { status: "done", answer: "連線池太小。" });
  assert.equal(lead.requests.length, 1);
  const seen = JSON.stringify(lead.requests[0]);
  for (const part of ["找出逾時的原因", "連線池已滿", "worker 增加到 16", "流量持平"]) assert.ok(seen.includes(part), `lead 少了 ${part}`);
  assert.doesNotMatch(seen, /原始雜訊/);
  assert.match(JSON.stringify(sub.requests), /原始雜訊/);
});

test("4. reset 後從筆記繼續，做完的不重做", async () => {
  const disk: Disk = new Map();
  const first = await runProject(project(disk, fakeLlm("連線池已滿。", "worker 增加到 16。"), fakeLlm(), 2));
  assert.deepEqual(first, { status: "paused", remaining: ["traffic"] });

  const sub = fakeLlm("流量持平。"); // 劇本只有一句，重做任何一項都會出錯
  const lead = fakeLlm("連線池太小。");
  const second = await runProject(project(new Map(disk), sub, lead));
  assert.deepEqual(second, { status: "done", answer: "連線池太小。" });
  assert.match(JSON.stringify(sub.requests[0]), /流量有沒有增加/);
  assert.match(JSON.stringify(lead.requests[0]), /連線池已滿/);
});

test("5. 一個調查失敗，不影響其他的；下次只重做失敗的", async () => {
  const disk: Disk = new Map();
  const first = await runProject(project(disk, fakeLlm("連線池已滿。", "長".repeat(80), "流量持平。"), fakeLlm()));
  assert.deepEqual(first, { status: "paused", remaining: ["deploy"] });
  assert.match(openNotes(disk).all().find((n) => n.id === "deploy")!.text, /80/);
  const second = await runProject(project(disk, fakeLlm("worker 增加到 16。"), fakeLlm("連線池太小。")));
  assert.equal(second.status, "done");
});
