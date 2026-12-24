import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { compare, PAIRS, positionBias, runJudge, summary, verbosityBias } from "./main.ts";

test("偏好第一則：只問一次會錯，交換後變成不一致", async () => {
  const s = summary((await runJudge(positionBias)).rows);
  assert.deepEqual(s, { singleWrong: 3, inconsistent: 5, swappedWrong: 0, lengthFlagged: ["p1"] });
});

test("偏好長的：交換順序抓不到，因為兩次都選同一則", async () => {
  const s = summary((await runJudge(verbosityBias)).rows);
  assert.equal(s.inconsistent, 0);
  assert.equal(s.swappedWrong, 3);
});

test("長度警示抓到三題判錯的，也會多抓一些判對的", async () => {
  const { rows } = await runJudge(verbosityBias);
  const wrong = rows.filter((r) => r.swapped !== r.human).map((r) => r.id);
  const flagged = summary(rows).lengthFlagged;
  assert.ok(wrong.every((id) => flagged.includes(id)));
  assert.ok(flagged.length > wrong.length);
});

test("第二次真的交換了順序", async () => {
  const { requests } = await runJudge(positionBias);
  const [one, two] = requests.map((r) => JSON.parse(String(r.messages[0]!.content)) as { first: string; second: string });
  assert.deepEqual([one!.first, one!.second], [two!.second, two!.first]);
});

test("第二次的 first 是 b；兩次都平手才是平手", async () => {
  const say = (winner: string) => JSON.stringify({ critique: "", winner });
  const run = (...winners: string[]) => compare(fakeLlm(...winners.map(say)), PAIRS[0]!);
  assert.deepEqual([await run("first", "second"), await run("second", "first"), await run("first", "first"), await run("tie", "tie"), await run("first", "tie")], ["a", "b", "inconsistent", "tie", "inconsistent"]);
});
