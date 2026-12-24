import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { askNicely, EMPLOYEE, filterFirst, forgottenIndex, QUESTION, TAGS } from "./main.ts";

test("請模型保密：沒有權限的內容已經送給模型了", async () => {
  const llm = fakeLlm("（不管模型怎麼回答）");
  const { found } = await askNicely(llm, EMPLOYEE, QUESTION, TAGS);
  assert.deepEqual(found, ["salary", "rival"]);
  assert.match(String(llm.requests[0]!.system), /王經理調薪[\s\S]*乙公司明年/);
});

test("而且他有權限的那一份，反而被擠掉了", async () => {
  assert.ok(!(await askNicely(fakeLlm("x"), EMPLOYEE, QUESTION, TAGS)).found.includes("policy"));
});

test("查詢時就過濾：模型只看到有權限的內容，Email 已遮罩", async () => {
  const llm = fakeLlm("每年 4 月調薪。");
  const { found } = await filterFirst(llm, EMPLOYEE, QUESTION, TAGS);
  assert.deepEqual(found, ["policy"]);
  const system = String(llm.requests[0]!.system);
  assert.ok(!/王經理|乙公司|hr@/.test(system));
  assert.ok(system.includes("請洽 [EMAIL]"));
});

test("HR 看得到調薪名單，但看不到別的公司", async () => {
  const { found } = await filterFirst(fakeLlm("x"), { tenantId: "甲公司", role: "hr" }, QUESTION, TAGS);
  assert.deepEqual(found, ["salary", "policy"]);
});

test("刪除時，索引要一起刪", () => {
  assert.deepEqual(forgottenIndex(), { stale: ["已離職員工的考績"], fixed: [] });
});
