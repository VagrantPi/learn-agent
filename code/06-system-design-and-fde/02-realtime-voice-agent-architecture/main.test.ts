import assert from "node:assert/strict";
import test from "node:test";
import { onInterrupted, play, runCall, schedule, splitSentences, TIMING } from "./main.ts";

test("沒有防護：插話之後，舊的回覆繼續講", async () => {
  const call = await runCall(false);
  assert.equal(call.dropped, 0);
  assert.ok(call.talkedOverMs > 3000);
  assert.ok(call.secondFirstAudioMs > 2000, "新的回答排在舊的後面");
});

test("有防護：插話的那一刻就停", async () => {
  const call = await runCall(true);
  assert.equal(call.talkedOverMs, 0);
  assert.equal(call.dropped, 2, "一段還在排隊，一段插話之後才送到");
  assert.equal(call.firstAudioMs, 850);
  assert.equal(call.secondFirstAudioMs, 850);
});

test("歷史只留使用者聽到的部分", async () => {
  const [guarded, naive] = [await runCall(true), await runCall(false)];
  const history = (call: typeof guarded) => call.requests[1]!.messages[1]!.content;
  assert.equal(history(guarded), "您的訂（被打斷）");
  assert.equal(history(naive), "您的訂單明天送達。這次由黑貓配送。需要我改時間嗎？");
});

test("插話之後才送到的舊聲音也要丟掉", () => {
  const late = [{ at: 100, generationId: 1, text: "甲", ms: 200 }, { at: 900, generationId: 1, text: "乙", ms: 200 }];
  assert.deepEqual(play(late, 500, true), { heard: [{ generationId: 1, text: "甲", from: 100, to: 300 }], dropped: 1 });
  assert.equal(play(late, 500, false).heard.length, 2);
});

test("第一句寫完就送 TTS，不等全部寫完", () => {
  assert.deepEqual(splitSentences("好。真的嗎？還沒說完"), ["好。", "真的嗎？", "還沒說完"]);
  const [short] = schedule("好。", 1, 0), [long] = schedule("好。第二句。第三句。", 1, 0);
  assert.equal(short!.at, long!.at, "後面有幾句，不影響第一句的時間");
  assert.equal(short!.at, TIMING.turnDetection + TIMING.stt + TIMING.llmFirstSentence + TIMING.ttsPerSentence + TIMING.network);
});

test("有副作用的工具不能當作沒發生", () => {
  assert.match(onInterrupted({ name: "取消訂單", sideEffect: true }), /寫進歷史/);
  assert.match(onInterrupted({ name: "查詢訂單", sideEffect: false }), /忽略結果/);
});
