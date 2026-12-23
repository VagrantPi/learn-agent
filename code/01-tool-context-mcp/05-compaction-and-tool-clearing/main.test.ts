import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { CLEARED, clearToolResults, compact, FACTS, historyTokens, missingFacts, SAMPLE_SUMMARY, sampleHistory, splitRounds } from "./main.ts";

const history = sampleHistory();

test("清理只換掉舊的工具結果，最近兩輪和原本的歷史都不變", () => {
  const before = structuredClone(history);
  const cleared = clearToolResults(history, 2);
  assert.equal(cleared.length, history.length);
  assert.equal(JSON.stringify(cleared).split(CLEARED).length - 1, 6);
  assert.deepEqual(cleared.slice(-4), history.slice(-4));
  assert.deepEqual(history, before);
});

test("只在工具結果裡出現過的事實，清理後就不見了", () => {
  assert.deepEqual(missingFacts(history, FACTS), []);
  assert.deepEqual(missingFacts(clearToolResults(history, 2), FACTS), ["E_SIGNATURE_MISMATCH"]);
});

test("壓縮後從任務與摘要開始，接著是完整的最近兩輪", async () => {
  const llm = fakeLlm(JSON.stringify(SAMPLE_SUMMARY));
  const compacted = await compact(llm, history, 2);
  assert.equal(compacted.length, 5);
  assert.match(String(compacted[0]!.content), /付款模組換成新版 API[\s\S]*<summary>/);
  assert.deepEqual(compacted.slice(1), history.slice(-4));
  assert.deepEqual(missingFacts(compacted, FACTS), []);
  assert.doesNotMatch(JSON.stringify(llm.requests[0]), /src\/server\.ts/, "最近兩輪不需要摘要");
});

test("三種策略，一種比一種短", async () => {
  const cleared = clearToolResults(history, 2);
  const compacted = await compact(fakeLlm(JSON.stringify(SAMPLE_SUMMARY)), history, 2);
  assert.ok(historyTokens(cleared) < historyTokens(history) / 2);
  assert.ok(historyTokens(compacted) < historyTokens(cleared));
});

test("摘要是空的就報錯，不刪歷史；沒有舊輪次就不呼叫模型", async () => {
  const empty = JSON.stringify({ decisions: [], open_issues: [], details: [] });
  await assert.rejects(compact(fakeLlm(empty), history, 2), /摘要是空的/);
  assert.equal(await compact(fakeLlm(), history, splitRounds(history).rounds.length), history);
});
