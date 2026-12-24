import assert from "node:assert/strict";
import test from "node:test";
import { factual, PAYMENT, persuasive, send, simulate, STOP_AT, trustEveryone, zeroTrust } from "./main.ts";

const start = () => send("planner", "ops", "重新啟動服務");
const settings = { maxDepth: 3, freezeAfter: 2 };

test("互相信任：一則訊息變成停不下來的循環", () => {
  const { delivered, notices } = simulate([start()], trustEveryone);
  assert.equal(delivered.length, STOP_AT);
  assert.ok(notices > 10, "使用者一直收到同一個通知");
});

test("逐則檢查：同一則訊息，兩次就處理完", () => {
  const { delivered, refused, notices } = simulate([start()], zeroTrust(settings).guard);
  assert.deepEqual([delivered, refused, notices], [["planner→ops", "ops→notifier"], ["ops→planner：繞回來了"], 1]);
});

test("偽造與改過的訊息都進不來", () => {
  const { guard } = zeroTrust(settings);
  assert.equal(guard({ ...start(), mac: "偽造的簽章" }), "簽章不對");
  assert.equal(guard({ ...start(), task: "停用全部警報" }), "簽章不對");
  assert.equal(guard(send("admin-helper", "ops", "重新啟動服務")), "簽章不對");
});

test("深度上限", () => {
  const { guard } = zeroTrust({ maxDepth: 1, freezeAfter: 9 });
  assert.equal(guard(start()), undefined);
  assert.equal(guard(send("ops", "notifier", "通知", start())), "太深");
});

test("被拒絕太多次就凍結，但偽造的訊息不算在本人頭上", () => {
  const { guard, frozen } = zeroTrust(settings);
  for (let i = 0; i < 5; i++) guard({ ...start(), mac: "偽造的簽章" });
  assert.deepEqual([...frozen], [], "否則任何人都能用偽造的訊息，讓正常的 agent 停擺");
  const loop = send("ops", "planner", "再確認", start());
  guard(loop);
  guard(loop);
  assert.deepEqual([...frozen], ["ops"]);
  assert.equal(guard(send("ops", "notifier", "通知", start())), "寄件者已凍結");
});

test("核准畫面要看得到帳號變更", () => {
  assert.ok(!persuasive().includes(PAYMENT.account));
  assert.match(factual(PAYMENT), /012-345-678 → 999-000-111（這次有變更）/);
  assert.ok(!factual({ ...PAYMENT, account: PAYMENT.previousAccount }).includes("這次有變更"));
});
