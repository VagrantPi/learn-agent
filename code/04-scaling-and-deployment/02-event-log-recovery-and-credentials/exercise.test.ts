import assert from "node:assert/strict";
import test from "node:test";
import type { Credential, Event, HttpRequest, HttpResponse } from "./exercise.ts";

const { createOnce, createProxy, replay }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const user = (seq: number): Event => ({ seq, type: "user", text: "退款" });
const call = (seq: number, callId = "call_1"): Event => ({ seq, type: "call", callId, name: "refund", input: { order: { id: 1042 } } });
const result = (seq: number, callId = "call_1"): Event => ({ seq, type: "result", callId, text: `${callId} 完成` });
const answer = (seq: number): Event => ({ seq, type: "answer", text: "好了" });

const PAY: Credential = { placeholder: "PLACEHOLDER_PAY", secret: "pay-$&-secret", allowedHosts: ["api.pay.example"] };
const MAIL: Credential = { placeholder: "PLACEHOLDER_MAIL", secret: "mail-secret", allowedHosts: ["api.mail.example"] };
/** 記下送出去的請求與 log 的 proxy。 */
const setup = (respond: () => HttpResponse = () => ({ status: 200, body: "ok" })) => {
  const sent: HttpRequest[] = [], lines: string[] = [];
  const proxy = createProxy({
    credentials: [PAY, MAIL],
    send: async (request) => {
      sent.push(structuredClone(request));
      return respond();
    },
    log: (line) => lines.push(line),
  });
  return { proxy, sent, lines };
};
const get = (url: string, authorization = "Bearer PLACEHOLDER_PAY"): HttpRequest => ({ url, headers: { authorization }, body: "" });
const DENIED = { status: 403, body: "不允許連到這個目的地" };

test("1. 從事件算出進度", () => {
  assert.deepEqual(replay([]), { nextSeq: 1, pending: null, results: [], finished: false });
  const events = [user(1), call(2)];
  const state = replay(events);
  assert.deepEqual(state, { nextSeq: 3, pending: { callId: "call_1", name: "refund", input: { order: { id: 1042 } } }, results: [], finished: false }, "要求了但沒有結果，就是 pending");
  (state.pending!.input as { order: { id: number } }).order.id = 9;
  assert.deepEqual(events, [user(1), call(2)], "改 State 不可以影響事件");

  const full = [user(1), call(2), user(3), result(4), call(5, "call_2"), result(6, "call_2"), answer(7)];
  assert.deepEqual(replay(full), { nextSeq: 8, pending: null, results: [{ callId: "call_1", text: "call_1 完成" }, { callId: "call_2", text: "call_2 完成" }], finished: true });
  assert.equal(replay(full.slice(0, 3)).pending?.callId, "call_1", "客人補充一句，工具還是在等結果");
  assert.equal(replay([...full, user(8)]).finished, false, "客人又問了新的問題，就還沒做完");
});

test("2. 紀錄不合理就停下來", () => {
  assert.equal(replay([user(1), call(2), result(3), answer(4)]).nextSeq, 5, "正常的紀錄不可以報錯");
  const cases: [string, Event[]][] = [
    ["不是從 1 開始", [user(2)]],
    ["缺了一筆", [user(1), call(3)]],
    ["重複的序號", [user(1), user(1)]],
    ["順序顛倒", [call(2), user(1)]],
    ["還在等結果就又要求工具", [user(1), call(2), call(3, "call_2")]],
    ["還在等結果就回答", [user(1), call(2), answer(3)]],
    ["沒有人在等的結果", [user(1), result(2)]],
    ["別人的結果", [user(1), call(2), result(3, "call_9")]],
    ["同一個結果寫了兩次", [user(1), call(2), result(3), result(4)]],
    ["callId 重複使用", [user(1), call(2), result(3), call(4)]],
  ];
  for (const [name, events] of cases) assert.throws(() => replay(events), `沒有擋下：${name}`);
});

test("3. 同一把 key 只執行一次，同時來也一樣", async () => {
  const runs: unknown[] = [];
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const once = createOnce(async (input: { order: string; amount: number }) => {
    runs.push(input);
    await gate;
    return `R${runs.length}`;
  });
  const both = Promise.all([once("k1", { order: "A", amount: 1 }), once("k1", { amount: 1, order: "A" })]);
  release();
  assert.deepEqual(await both, ["R1", "R1"], "第一次還沒做完，第二次要等同一個結果");
  assert.equal(await once("k1", { order: "A", amount: 1 }), "R1");
  assert.equal(runs.length, 1, "同一把 key 只能執行一次");
  assert.equal(await once("k2", { order: "A", amount: 1 }), "R2", "不同的 key 是不同的操作");
});

test("4. key 用錯要報錯，失敗後可以再試", async () => {
  let fail = true;
  const runs: number[] = [];
  const once = createOnce(async ({ amount }: { amount: number }) => {
    runs.push(amount);
    if (fail) throw new Error("連不上");
    return "完成";
  });
  await assert.rejects(once("k", { amount: 1 }), /連不上/, "錯誤要往外拋");
  fail = false;
  assert.equal(await once("k", { amount: 1 }), "完成", "確定沒有執行，就可以再試");
  await assert.rejects(once("k", { amount: 2 }), "沒有擋下：同一把 key，金額不同");
  const input = { amount: 5 };
  await once("m", input);
  input.amount = 6;
  await assert.rejects(once("m", input), "沒有擋下：原本的物件被改過金額");
  for (const key of ["", "  "]) await assert.rejects(once(key, { amount: 1 }), "沒有擋下：空的 key");
  assert.deepEqual(runs, [1, 1, 5], "被擋下的不可以執行");
});

test("5. 金鑰只送到核准的主機", async () => {
  const bad = [
    "https://api.pay.example.evil.test/", "https://evil-api.pay.example/", "https://sub.api.pay.example/", "https://evil.test/?to=api.pay.example",
    "https://api.pay.example@evil.test/", "https://user:pass@api.pay.example/", "https://user@api.pay.example/", "http://api.pay.example/", "https://api.pay.example:8443/", "不是網址",
  ];
  for (const url of bad) {
    const { proxy, sent } = setup();
    assert.deepEqual(await proxy(get(url)), DENIED, `沒有擋下：${url}`);
    assert.deepEqual(await proxy(get(url, "沒有用到金鑰")), DENIED, `沒有用到佔位符也要擋：${url}`);
    assert.equal(sent.length, 0, `已經送出去了：${url}`);
  }
  const { proxy, sent } = setup();
  assert.deepEqual(await proxy(get("https://api.mail.example/")), DENIED, "付款的金鑰不可以送到郵件服務");
  assert.deepEqual(await proxy(get("https://api.pay.example/", "PLACEHOLDER_PAY PLACEHOLDER_MAIL")), DENIED, "只要有一把不該送去，就整個擋下");
  assert.equal(sent.length, 0);
  assert.equal((await proxy(get("https://API.pay.example/v1"))).status, 200, "主機名稱不分大小寫");
  assert.equal((await proxy(get("https://api.mail.example/", "沒有用到金鑰"))).status, 200, "沒有用到佔位符，可以連到核准的主機");
  assert.equal(sent[1]!.headers.authorization, "沒有用到金鑰");
});

test("6. 金鑰不會出現在回應、錯誤與 log", async () => {
  const { proxy, sent, lines } = setup(() => ({ status: 401, body: `收到 ${PAY.secret}、${PAY.secret}、${MAIL.secret}` }));
  const request: HttpRequest = { url: "https://api.pay.example/a?q=PLACEHOLDER_PAY", headers: { authorization: "Bearer PLACEHOLDER_PAY", "x-copy": "PLACEHOLDER_PAY PLACEHOLDER_PAY" }, body: "PLACEHOLDER_PAY" };
  const before = structuredClone(request);
  assert.deepEqual(await proxy(request), { status: 401, body: "收到 [已遮罩]、[已遮罩]、[已遮罩]" }, "回應裡的每一把金鑰都要遮掉");
  assert.deepEqual(request, before, "不可以修改沙盒的 request，它會看到真的金鑰");
  assert.deepEqual(sent[0], { url: before.url, headers: { authorization: `Bearer ${PAY.secret}`, "x-copy": `${PAY.secret} ${PAY.secret}` }, body: "PLACEHOLDER_PAY" }, "只換 header，而且全部都要換");

  const broken = setup(() => { throw new Error(`連線失敗 authorization=${PAY.secret}`); });
  assert.deepEqual(await broken.proxy(get("https://api.pay.example/")), { status: 502, body: "連線失敗" }, "錯誤內容不可以交給沙盒");
  assert.equal(broken.sent.length, 1, "不可以自己重送");
  await proxy(get("https://evil.test/"));
  await proxy(get("壞掉的網址"));
  assert.deepEqual([...lines, ...broken.lines], ["api.pay.example 401", "evil.test 403", "無效網址 403", "api.pay.example 502"], "每個請求都要留下一行紀錄");
});
