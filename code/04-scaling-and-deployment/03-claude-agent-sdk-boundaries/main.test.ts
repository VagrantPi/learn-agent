import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { checkRecipient, createMailbox, guarded, noExternalSend, runAgent, unguarded } from "./main.ts";

/** 第 n 個工具結果，也就是模型實際看到的內容。 */
const resultAt = (messages: { content: unknown }[], n: number) => (messages[n * 2]!.content as { content: string; is_error: boolean }[])[0]!;

test("沒有檢查時，信直接寄到公司外面", async () => {
  const { box, result } = await unguarded();
  assert.deepEqual([box.sent, box.drafts], [["lin@acme.example"], []]);
  assert.equal(result.status, "done");
});

test("hook 拒絕就不執行，模型收到原因後改存草稿", async () => {
  const { box, result } = await guarded();
  assert.deepEqual(box.sent, []);
  const denied = resultAt(result.messages, 2);
  assert.deepEqual([denied.content, denied.is_error], ["被拒絕：寄給公司以外的人需要真人確認，請改用 save_draft", true]);
  assert.equal(box.drafts.at(-1), "lin@acme.example");
});

test("hook 自己壞掉，也不執行", async () => {
  const box = createMailbox();
  const llm = fakeLlm({ tool: "send_email", input: { body: "沒有收件人" } }, "沒有寄出。");
  const { messages } = await runAgent("寄信", { llm, tools: box.tools, preToolUse: [noExternalSend], maxTurns: 3 });
  assert.equal(resultAt(messages, 1).content, "被拒絕：安全檢查失敗");
  assert.deepEqual(box.sent, []);
});

test("規則檢查：格式錯誤是 error，沒寄過是 warning", async () => {
  const { result } = await guarded();
  const bad = resultAt(result.messages, 3), good = resultAt(result.messages, 4);
  assert.deepEqual([bad.content, bad.is_error], ["草稿已儲存\n[error] 收件人「lin@acme」不是完整的地址", true]);
  assert.deepEqual([good.content, good.is_error], ["草稿已儲存\n[warning] 以前沒有寄過信給 lin@acme.example，請使用者確認", false]);
  assert.deepEqual(checkRecipient(["a@b.example"])({ name: "save_draft", input: { to: "a@b.example" } }), []);
});

test("內部的信可以寄；很像公司網域的不行", () => {
  const decide = (to: string) => noExternalSend({ name: "send_email", input: { to } }).decision;
  assert.deepEqual(["amy@ours.example", "amy@OURS.example", "amy@evil-ours.example", "amy@ours.example.evil.test"].map(decide), ["allow", "allow", "deny", "deny"]);
});

test("一直要求工具，到了上限就停", async () => {
  const again = { tool: "search_emails", input: { query: "報價" } };
  const llm = fakeLlm(again, again, again);
  const result = await runAgent("找信", { llm, tools: createMailbox().tools, maxTurns: 2 });
  assert.deepEqual([result.status, llm.requests.length], ["max_turns", 2]);
});
