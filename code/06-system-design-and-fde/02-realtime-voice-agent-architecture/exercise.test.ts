import assert from "node:assert/strict";
import test from "node:test";
import type { Outcome, Session, State, VoiceEvent } from "./exercise.ts";

const { createVoiceSession }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const create = (turnTimeoutMs = 5000) => createVoiceSession({ turnTimeoutMs });
const feed = (session: Session, ...events: VoiceEvent[]) => events.map((event) => session.handle(event));
const ok = (state: State, cancel: number | null = null): Outcome => ({ accepted: true, reason: null, state, cancel });
const no = (reason: Outcome["reason"], state: State, cancel: number | null = null): Outcome => ({ accepted: false, reason, state, cancel });
const start = (at: number): VoiceEvent => ({ type: "speech_start", at });
const end = (at: number): VoiceEvent => ({ type: "speech_end", at });
const barge = (at: number): VoiceEvent => ({ type: "barge_in", at });
const tick = (at: number): VoiceEvent => ({ type: "tick", at });
const text = (at: number, generationId: number, words = "字"): VoiceEvent => ({ type: "text", at, generationId, text: words });
const audio = (at: number, generationId: number, chunk = "聲"): VoiceEvent => ({ type: "audio", at, generationId, chunk });
const done = (at: number, generationId: number): VoiceEvent => ({ type: "reply_end", at, generationId });

test("1. 一輪正常的對話", () => {
  const s = create();
  assert.deepEqual(s.report(), []);
  const outcomes = feed(s, start(100), end(1000), text(1300, 1, "明天"), audio(1700, 1, "明"), text(1750, 1, "送達"), audio(1900, 1, "天"), done(2600, 1));
  assert.deepEqual(outcomes, [ok("listening"), ok("thinking"), ok("thinking"), ok("speaking"), ok("speaking"), ok("speaking"), ok("idle")]);
  assert.deepEqual(s.report(), [{ generationId: 1, status: "done", text: "明天送達", chunks: ["明", "天"], dropped: 0, firstAudioMs: 700, totalMs: 1600 }]);
});

test("2. 插話時，舊的一輪立刻作廢", () => {
  const s = create();
  feed(s, start(0), end(100), audio(500, 1));
  assert.deepEqual(s.handle(barge(600)), ok("listening", 1), "要告訴呼叫端停掉第 1 輪");
  assert.deepEqual(feed(s, end(900), audio(1300, 2)), [ok("thinking"), ok("speaking")]);
  const [first, second] = s.report();
  assert.equal(first!.status, "interrupted");
  assert.equal(first!.totalMs, null, "沒有講完，就沒有總時間");
  assert.deepEqual([second!.generationId, second!.status, second!.firstAudioMs], [2, "active", 400]);
  const thinking = create();
  assert.deepEqual(feed(thinking, start(0), end(100), barge(200)), [ok("listening"), ok("thinking"), ok("listening", 1)], "還沒出聲也可以插話");
});

test("3. 晚到的舊內容要丟掉，並算進原本那一輪", () => {
  const s = create();
  feed(s, start(0), end(100), text(200, 1, "舊"), audio(300, 1, "舊"), barge(400));
  assert.deepEqual(feed(s, audio(410, 1), text(420, 1), done(430, 1)), [no("stale", "listening"), no("stale", "listening"), no("stale", "listening")]);
  feed(s, end(500), audio(700, 2, "新"));
  assert.deepEqual(s.handle(audio(710, 1, "舊")), no("stale", "speaking"), "新的回覆正在播，舊的聲音不可以混進來");
  assert.deepEqual(s.report().map((t) => [t.text, t.chunks, t.dropped]), [["舊", ["舊"], 3], ["", ["新"], 0]]);
  feed(s, done(800, 2));
  assert.deepEqual(s.handle(audio(810, 2)), no("stale", "idle"), "已經講完的一輪也算過期");
  assert.equal(s.report()[1]!.dropped, 1);
});

test("4. 時間倒退或不合法，什麼都不改變", () => {
  const s = create();
  feed(s, start(100), end(1000));
  const before = s.report();
  for (const at of [999, -1, NaN, Infinity]) assert.deepEqual(s.handle(audio(at, 1)), no("bad_time", "thinking"), `at 是 ${at}`);
  assert.deepEqual(s.report(), before);
  assert.deepEqual(s.handle(audio(1000, 1)), ok("speaking"), "時間相同是合法的");
  s.handle(audio(1200, 1));
  assert.equal(s.report()[0]!.firstAudioMs, 0, "第二段聲音不可以改掉第一段的時間");
  assert.deepEqual(s.handle(start(2000)), no("illegal", "speaking"));
  assert.deepEqual(s.handle(tick(1500)), no("bad_time", "speaking"), "被拒絕的事件，時間仍然往前走");
  const fresh = create();
  assert.deepEqual(fresh.handle(start(-5)), no("bad_time", "idle"));
  assert.deepEqual(fresh.handle(audio(-5, 9)), no("bad_time", "idle"), "先檢查時間，再檢查編號");
});

test("5. 不合理的狀態轉換要拒絕", () => {
  const s = create();
  assert.deepEqual(feed(s, end(0), audio(0, 1), text(0, 0), done(0, 1)), Array(4).fill(no("illegal", "idle")));
  s.handle(start(10));
  assert.deepEqual(feed(s, start(20), barge(20), audio(20, 1), text(20, 1), done(20, 1)), Array(5).fill(no("illegal", "listening")), "使用者還在說話");
  s.handle(end(30));
  assert.deepEqual(feed(s, start(40), end(40), done(40, 1), audio(40, 2), audio(40, 1.5), audio(40, NaN)), Array(6).fill(no("illegal", "thinking")));
  s.handle(audio(50, 1));
  assert.deepEqual(feed(s, start(60), end(60)), Array(2).fill(no("illegal", "speaking")));
  assert.deepEqual(s.report(), [{ generationId: 1, status: "active", text: "", chunks: ["聲"], dropped: 0, firstAudioMs: 20, totalMs: null }]);
});

test("6. 等太久就停掉這一輪", () => {
  const s = create(1000);
  feed(s, start(0), end(500));
  assert.deepEqual(feed(s, tick(1499), tick(1500)), [ok("thinking"), ok("idle", 1)], "剛好到時間就算逾時");
  assert.deepEqual(s.handle(audio(1600, 1)), no("stale", "idle"));
  assert.deepEqual(s.report(), [{ generationId: 1, status: "timeout", text: "", chunks: [], dropped: 1, firstAudioMs: null, totalMs: null }]);
  const late = create(1000);
  feed(late, start(0), end(500));
  assert.deepEqual(late.handle(audio(1500, 1)), no("stale", "idle", 1), "逾時之後才到的聲音，不可以播");
  const talking = create(1000);
  feed(talking, start(0), tick(9000), end(9500), audio(9600, 1));
  assert.deepEqual(feed(talking, tick(20_000), done(20_000, 1)), [ok("speaking"), ok("idle")], "只有等第一段聲音時才算逾時");
  for (const bad of [0, -1, NaN, Infinity]) assert.throws(() => create(bad), `turnTimeoutMs 是 ${bad}`);
});

test("7. 逾時或講完的瞬間開口，不可以漏掉", () => {
  const s = create(1000);
  feed(s, start(0), end(500));
  assert.deepEqual(s.handle(barge(1500)), ok("listening", 1), "舊的逾時了，但使用者說的話要收下");
  assert.deepEqual(s.report().map((t) => t.status), ["timeout", "active"]);
  feed(s, end(1600), audio(1700, 2), done(1800, 2));
  assert.deepEqual(s.handle(barge(1801)), ok("listening"), "剛好講完，沒有東西要取消");
  assert.deepEqual(s.report().map((t) => [t.generationId, t.status]), [[1, "timeout"], [2, "done"], [3, "active"]]);
});

test("8. 外面改不動，兩通電話互不影響", () => {
  const options = { turnTimeoutMs: 1000 };
  const a = createVoiceSession(options), b = create();
  options.turnTimeoutMs = 1;
  feed(a, start(0), end(10), audio(500, 1));
  const report = a.report();
  report[0]!.status = "done";
  report[0]!.chunks.push("假的");
  report.length = 0;
  a.handle(audio(600, 1)).state = "idle";
  assert.deepEqual(a.report(), [{ generationId: 1, status: "active", text: "", chunks: ["聲", "聲"], dropped: 0, firstAudioMs: 490, totalMs: null }]);
  assert.deepEqual(b.report(), []);
  assert.deepEqual(b.handle(start(0)), ok("listening"));
  const frozen = Object.freeze(end(5));
  assert.deepEqual(b.handle(frozen), ok("thinking"));
});
