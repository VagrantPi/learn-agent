import assert from "node:assert/strict";
import test from "node:test";
import { demo, DEV, PROMPT_V2, TEST, TRAIN } from "./main.ts";

test("v1 漏抓暗示法律行動的，也冤枉了只是生氣的；無效回應另外算", async () => {
  const { v1Dev } = await demo();
  assert.deepEqual(v1Dev, { bothPass: 2, bothFail: 2, missed: ["d3", "d7"], falseAlarm: ["d2"], invalid: ["d8"] });
});

test("v2 在 dev 全對，在 test 仍漏了一筆：dev 的分數會偏高", async () => {
  const { v2Dev, v2Test } = await demo();
  assert.deepEqual(v2Dev, { bothPass: 4, bothFail: 4, missed: [], falseAlarm: [], invalid: [] });
  assert.deepEqual(v2Test, { bothPass: 4, bothFail: 3, missed: ["x5"], falseAlarm: [], invalid: [] });
});

test("三份資料沒有重疊，prompt 裡只有 train 的案例", () => {
  const all = [...TRAIN, ...DEV, ...TEST];
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
  for (const e of TRAIN) assert.ok(PROMPT_V2.includes(e.critique));
  for (const e of [...DEV, ...TEST]) assert.ok(!PROMPT_V2.includes(e.customer));
});

test("judge 看不到真人的標註和評語", async () => {
  const { requests } = await demo();
  assert.equal(requests.length, TEST.length);
  for (const [i, r] of requests.entries()) assert.ok(!JSON.stringify(r.messages).includes(TEST[i]!.critique));
});

test("永遠說 pass：95 筆一致，一筆失敗都沒抓到", async () => {
  assert.deepEqual((await demo()).lazy, { agree: 95, total: 100, caught: 0, failures: 5 });
});
