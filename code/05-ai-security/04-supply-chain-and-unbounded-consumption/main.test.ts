import assert from "node:assert/strict";
import test from "node:test";
import { createMeter, EVENTS, LIMITS, PACKAGES, replay, review } from "./main.ts";

test("只有審查過的那一份可以安裝", () => {
  assert.deepEqual(PACKAGES.map(([, pkg]) => review(pkg)), [
    [], ["不在核准清單"], ["內容和審查時不同"], ["版本是 1.5.0，核准的是 1.4.2", "多要了權限：email.send"],
  ]);
});

test("依序遇到每一道限制", () => {
  const { results, used } = replay(EVENTS);
  assert.deepEqual(results.map((r) => r.split("：")[1]), ["完成", "輸入太長", "模型失敗", "模型失敗", "熔斷中", "太頻繁", "完成", "預算不足"]);
  assert.ok(used <= LIMITS.budget);
});

test("冷卻時間剛好到，就可以再試", () => {
  let time = 0;
  const meter = createMeter(() => time);
  for (let i = 0; i < LIMITS.failures; i++) { assert.equal(meter.before("問題"), null); meter.after(null); }
  time = LIMITS.cooldownMs - 1;
  assert.equal(meter.before("問題"), "熔斷中");
  time = LIMITS.cooldownMs;
  assert.equal(meter.before("問題"), null);
});

test("失敗的呼叫，輸入一樣要算錢", () => {
  const meter = createMeter(() => 0);
  meter.before("四個字嗎");
  meter.after(null);
  assert.equal(meter.used(), 4);
});
