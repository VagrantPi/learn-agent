import assert from "node:assert/strict";
import test from "node:test";
import { credentialDemo, recoveryDemo } from "./main.ts";

test("沙盒裡只有佔位符，合法的請求仍然成功", () => {
  const { env, ok, received } = credentialDemo();
  assert.equal(env, '{"PAY_API_KEY":"PLACEHOLDER_PAY"}');
  assert.equal(ok.status, 200);
  assert.equal(received[0]!.headers.authorization, "Bearer demo-secret-123");
});

test("金鑰只送到正確的目的地，也不會回到沙盒或紀錄", () => {
  const { env, ok, evil, otherTenant, log, received } = credentialDemo();
  assert.deepEqual([evil.status, otherTenant.status, received.length], [403, 403, 1]);
  assert.doesNotMatch(JSON.stringify([env, ok, evil, otherTenant, log]), /demo-secret/);
  assert.deepEqual(log, ["api.pay.example → 200", "api.pay.example.evil.test → 403"]);
});

test("不帶 key：退款成功但沒寫進紀錄，重播就退兩次", async () => {
  const { atCrash, refunds } = await recoveryDemo(false);
  assert.deepEqual(atCrash.map((e) => e.type), ["user", "model"]);
  assert.deepEqual(refunds, [1200, 1200]);
});

test("帶 key：重播拿到上次的結果，只退一次", async () => {
  const { events, refunds } = await recoveryDemo(true);
  assert.deepEqual(refunds, [1200]);
  assert.deepEqual(events.map((e) => [e.seq, e.type]), [[1, "user"], [2, "model"], [3, "tool_result"], [4, "model"]]);
  assert.equal(events[2]!.type === "tool_result" && events[2]!.text, "已退款 1200 元，編號 R1");
});

test("可以只取某個時間點之前的幾筆", async () => {
  assert.deepEqual((await recoveryDemo(true)).beforeRefund.map((e) => e.seq), [1, 2]);
});
