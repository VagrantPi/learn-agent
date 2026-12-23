import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { evaluate, refine } from "./main.ts";

const found = (...problems: string[]) => JSON.stringify({ problems });

test("第一版就通過，不多花呼叫", async () => {
  const llm = fakeLlm("好信", found());
  assert.deepEqual(await refine(llm, "客訴"), { draft: "好信", problems: [], passed: true, rounds: 1 });
  assert.equal(llm.requests.length, 2);
});

test("沒通過時，意見和上一版都交給 generator", async () => {
  const llm = fakeLlm("冷淡的信", found("沒有道歉"), "誠懇的信", found());
  assert.equal((await refine(llm, "客訴")).draft, "誠懇的信");
  const revision = String(llm.requests[2]!.messages[0]!.content);
  assert.match(revision, /冷淡的信/);
  assert.match(revision, /沒有道歉/);
});

test("到達上限時，回傳問題最少的一版，並標示未通過", async () => {
  const llm = fakeLlm("甲", found("1", "2"), "乙", found("1"), "丙", found("1", "2", "3"));
  assert.deepEqual(await refine(llm, "客訴"), { draft: "乙", problems: ["1"], passed: false, rounds: 3 });
});

test("評估結果格式錯誤，不能當成通過", async () => {
  await assert.rejects(evaluate(fakeLlm("{}"), "客訴", "信"), /格式錯誤/);
  await assert.rejects(evaluate(fakeLlm('{"problems":[1]}'), "客訴", "信"), /格式錯誤/);
});
