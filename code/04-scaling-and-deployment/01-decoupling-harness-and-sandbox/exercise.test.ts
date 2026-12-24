import assert from "node:assert/strict";
import test from "node:test";
import type { Decision, Deps, Event, Sandbox } from "./exercise.ts";

const { createHands, createLog, SandboxDown, step, wake }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const user: Event = { type: "user", text: "加總" };
const call = (input: unknown = {}): Decision => ({ call: { name: "sum", input } });

/** 依劇本執行的 sandbox 供應器。每個陣列是一個 sandbox，Error 代表那次會拋出。 */
const supply = (...boxes: ((string | Error)[] | Error)[]) => {
  const runs: string[] = [];
  let made = 0;
  const provision = async (): Promise<Sandbox> => {
    const script = boxes[made++];
    const id = made;
    if (script === undefined) throw new Error("建立太多 sandbox");
    if (script instanceof Error) throw script;
    return {
      async execute(name, input) {
        runs.push(`${id}:${name}:${JSON.stringify(input)}`);
        const next = script.shift();
        if (next === undefined) throw new Error("執行太多次");
        if (next instanceof Error) throw next;
        return next;
      },
    };
  };
  return { provision, runs, made: () => made };
};
/** 只看事件決定下一步的模型：有幾個結果，就回答劇本的第幾句。 */
const brain = (...script: Decision[]) => {
  const seen: Event[][] = [];
  const run = async (events: Event[]) => {
    seen.push(structuredClone(events));
    const next = script[events.filter((e) => e.type === "result").length];
    if (!next) throw new Error("模型呼叫太多次");
    events.length = 0; // 模型亂改收到的資料，也不可以影響紀錄
    return structuredClone(next);
  };
  return { run, seen };
};
const start = (...events: Event[]) => {
  const log = createLog();
  for (const e of events) log.emit(e);
  return log;
};

test("1. 紀錄只能新增，外面怎麼改都不影響", () => {
  const log = createLog();
  const event = { type: "call" as const, callId: "call_1", name: "sum", input: { files: ["a"] } };
  log.emit(user);
  log.emit(event);
  event.input.files.push("改");
  const expected: Event[] = [user, { type: "call", callId: "call_1", name: "sum", input: { files: ["a"] } }];
  assert.deepEqual(log.getEvents(), expected, "寫入時要複製");
  const got = log.getEvents();
  (got[1] as typeof event).input.files.push("改");
  got.pop();
  assert.deepEqual(log.getEvents(), expected, "拿出來時也要複製，包含裡面的物件");
  assert.deepEqual([log.getEvents(1), log.getEvents(2)], [[expected[1]], []], "從指定的位置開始拿");
});

test("2. 用到才建立 sandbox，之後重複使用", async () => {
  const s = supply(["1", new Error("找不到檔案"), "3"]);
  const hands = createHands({ provision: s.provision, maxSandboxes: 3 });
  assert.equal(s.made(), 0, "還沒用到，不可以先建立");
  assert.deepEqual(await hands.execute("sum", { a: 1 }), { ok: true, text: "1" });
  assert.deepEqual(await hands.execute("sum", {}), { ok: false, text: "找不到檔案" }, "一般錯誤要把原因告訴模型");
  assert.deepEqual(await hands.execute("sum", {}), { ok: true, text: "3" });
  assert.equal(s.made(), 1, "一般錯誤不用換 sandbox");
  assert.equal(s.runs[0], '1:sum:{"a":1}');

  const chat = supply();
  const log = start(user);
  await wake({ log, brain: brain({ answer: "你好" }).run, hands: createHands({ provision: chat.provision, maxSandboxes: 1 }), maxCalls: 1 }, 5);
  assert.equal(chat.made(), 0, "只是聊天，不需要 sandbox");
});

test("3. sandbox 掛掉就換新的，但不自己重跑", async () => {
  const s = supply([new SandboxDown("斷線")], ["2"]);
  const hands = createHands({ provision: s.provision, maxSandboxes: 3 });
  assert.deepEqual(await hands.execute("sum", {}), { ok: false, text: "執行環境中斷，可以再試一次" });
  assert.deepEqual([s.made(), s.runs.length], [1, 1], "要不要再試由模型決定，不可以自己重跑");
  assert.deepEqual(await hands.execute("sum", {}), { ok: true, text: "2" }, "掛掉的 sandbox 不可以再用");
  assert.equal(s.made(), 2);
});

test("4. 重建有上限，建立失敗也算一次", async () => {
  const s = supply(new Error("沒有機器"), [new SandboxDown("斷線")], ["不該用到"]);
  const hands = createHands({ provision: s.provision, maxSandboxes: 2 });
  assert.deepEqual(await hands.execute("sum", {}), { ok: false, text: "無法建立執行環境" });
  assert.equal((await hands.execute("sum", {})).text, "執行環境中斷，可以再試一次");
  for (let i = 0; i < 2; i++) assert.deepEqual(await hands.execute("sum", {}), { ok: false, text: "執行環境已達重建上限" }, "建立失敗也要算進上限");
  assert.equal(s.made(), 2, "到了上限就不可以再建立");

  const enough = supply(["1", "2"]);
  const one = createHands({ provision: enough.provision, maxSandboxes: 1 });
  await one.execute("sum", {});
  assert.deepEqual(await one.execute("sum", {}), { ok: true, text: "2" }, "上限算的是建立次數，不是執行次數");
  for (const maxSandboxes of [0, 1.5, NaN]) assert.throws(() => createHands({ provision: s.provision, maxSandboxes }), `沒有擋下：maxSandboxes = ${maxSandboxes}`);
});

test("5. 在任何一步換 harness，結果都一樣", async () => {
  const expected: Event[] = [
    user,
    { type: "call", callId: "call_1", name: "sum", input: { n: 1 } },
    { type: "result", callId: "call_1", ok: false, text: "執行環境中斷，可以再試一次" },
    { type: "call", callId: "call_2", name: "sum", input: { n: 2 } },
    { type: "result", callId: "call_2", ok: true, text: "2100" },
    { type: "answer", text: "2,100 元" },
  ];
  const script = [call({ n: 1 }), call({ n: 2 }), { answer: "2,100 元" }];
  const s = supply([new SandboxDown("斷線")], ["2100"]);
  const hands = createHands({ provision: s.provision, maxSandboxes: 3 });
  const log = start(user);
  for (let n = 2; n <= 6; n++) {
    const fresh: Deps = { log, brain: brain(...script).run, hands, maxCalls: 5 }; // 每一步都是新的 harness
    assert.equal(await step(fresh), n === 6 ? "done" : "continue");
    assert.deepEqual(log.getEvents(), expected.slice(0, n), "每一步只寫一筆，而且只靠紀錄接續");
  }
  assert.deepEqual(s.runs, ['1:sum:{"n":1}', '2:sum:{"n":2}'], "工具要收到模型給的 input");
  const b = brain();
  assert.equal(await step({ log, brain: b.run, hands, maxCalls: 5 }), "done");
  assert.deepEqual([log.getEvents().length, b.seen.length], [6, 0], "做完了就不要再呼叫模型");

  const other = brain(...script);
  const again = start(...expected.slice(0, 3));
  assert.equal(await wake({ log: again, brain: other.run, hands: createHands({ provision: supply(["2100"]).provision, maxSandboxes: 1 }), maxCalls: 5 }, 9), "done");
  assert.deepEqual(again.getEvents(), expected);
  assert.deepEqual(other.seen[0], expected.slice(0, 3), "模型要看到之前的全部事件");
});

test("6. 一定會停，出錯不留下半筆紀錄", async () => {
  const s = supply(["1", "2", "3"]);
  const hands = createHands({ provision: s.provision, maxSandboxes: 1 });
  const log = start(user);
  const deps: Deps = { log, brain: brain(call(), call(), call()).run, hands, maxCalls: 2 };
  assert.equal(await wake(deps, 3), "paused");
  assert.equal(log.getEvents().length, 4, "走幾步就寫幾筆");
  assert.equal(await wake(deps, 50), "done");
  assert.deepEqual(log.getEvents().slice(-2), [{ type: "result", callId: "call_2", ok: true, text: "2" }, { type: "stopped", reason: "工具次數已達上限" }], "上限要從紀錄計算，換 harness 也不會歸零");
  assert.equal(await step(deps), "done", "stopped 也是做完了");
  assert.equal(log.getEvents().length, 6);

  const last = start(user, { type: "call", callId: "call_1", name: "sum", input: {} }, { type: "result", callId: "call_1", ok: true, text: "1" });
  await step({ log: last, brain: brain(call(), { answer: "1 元" }).run, hands, maxCalls: 1 });
  assert.deepEqual(last.getEvents().at(-1), { type: "answer", text: "1 元" }, "次數用完，還是可以回答");

  const over = start(...last.getEvents().slice(0, 3));
  assert.equal(await step({ log: over, brain: brain(call(), call()).run, hands, maxCalls: 1 }), "done", "停下來就是做完了");

  const broken = start(user);
  await assert.rejects(step({ log: broken, brain: async () => { throw new Error("逾時"); }, hands, maxCalls: 1 }), /逾時/, "模型的錯誤要往外拋");
  assert.deepEqual(broken.getEvents(), [user], "模型失敗時，紀錄要維持原樣");
  await assert.rejects(step({ ...deps, log: createLog() }), "沒有擋下：空的 session");
  for (const n of [0, 1.5, NaN]) await assert.rejects(wake({ ...deps, log: start(user) }, n), `沒有擋下：maxSteps = ${n}`);
});
