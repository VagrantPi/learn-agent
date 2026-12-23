import assert from "node:assert/strict";
import test from "node:test";
import { Workspace } from "../../shared/workspace.ts";
import { runCode } from "../07-code-execution-with-mcp/main.ts";
import { filesApi, requestTokens, saveSkill, skillIndex, skillsApi, TAG_SKILL, twoSessions } from "./main.ts";

test("中間結果存成檔案，另一段程式可以接著用，內容不必輸出", async () => {
  const ws = new Workspace();
  const files = filesApi(ws);
  const first = await runCode(`await files.write("workspace/ids.csv", ["C1", "C2"].join("\\n")); console.log("已存 2 筆");`, { files });
  assert.equal(first, "已存 2 筆");
  assert.equal(await runCode(`console.log((await files.read("workspace/ids.csv")).split("\\n").length);`, { files }), "2");
});

test("索引只有名稱與說明，不含用法和程式", () => {
  const ws = new Workspace();
  saveSkill(ws, TAG_SKILL);
  assert.equal(skillIndex(ws), `- ${TAG_SKILL.name}：${TAG_SKILL.description}`);
});

test("skill 可以帶不同參數重複使用", async () => {
  const ws = new Workspace();
  saveSkill(ws, { name: "greet", description: "打招呼", usage: "", code: "console.log(prefix + input.name)" });
  const skills = skillsApi(ws, { prefix: "嗨，" });
  assert.equal(await skills.greet!({ name: "小明" }), "嗨，小明");
});

test("第二個 session 從索引找到 skill，步驟與 token 都比較少", async () => {
  const { first, second, tags } = await twoSessions();
  const total = (requests: typeof first) => requests.reduce((sum, r) => sum + requestTokens(r), 0);
  assert.equal(second[0]!.messages.length, 1, "從空白的 context 開始");
  assert.match(String(second[0]!.system), /tag_pending_customers/);
  assert.doesNotMatch(String(first[0]!.system), /tag_pending_customers/);
  assert.ok(second.length < first.length);
  assert.ok(total(second) < total(first));
  assert.equal(tags.length, 10);
});
