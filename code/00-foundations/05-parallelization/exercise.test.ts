import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fakeLlm } from "../../shared/fake.ts";

const { mapLimit, reviewDraft }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

test("1. 結果順序和輸入相同，先完成的不會排到前面", async () => {
  const result = await mapLimit([20, 1, 5], 3, async (ms) => (await sleep(ms), ms * 2));
  assert.deepEqual(result, [40, 2, 10]);
});

test("2. 同時進行的數量剛好用滿上限，不會超過", async () => {
  let running = 0, peak = 0;
  await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async () => {
    peak = Math.max(peak, ++running);
    await sleep(2);
    running--;
  });
  assert.equal(peak, 3);
});

test("3. 空陣列、項目比上限少，都能正常結束", async () => {
  assert.deepEqual(await mapLimit([], 3, async (x) => x), []);
  assert.deepEqual(await mapLimit([1], 3, async (x) => x), [1]);
});

test("4. 每條規則各自得到結果", async () => {
  const llm = fakeLlm('{"flagged":false}', '{"flagged":true}');
  assert.deepEqual(await reviewDraft(llm, "草稿", ["承諾了政策外的補償", "透露其他客人的個資"]), [
    { rule: "承諾了政策外的補償", status: "pass" },
    { rule: "透露其他客人的個資", status: "fail" },
  ]);
});

test("5. 失敗標為 error，不當成通過，也不拖累其他條", async () => {
  const llm = fakeLlm("{}", '{"flagged":false}');
  assert.deepEqual((await reviewDraft(llm, "草稿", ["甲", "乙"])).map((r) => r.status), ["error", "pass"]);
});
