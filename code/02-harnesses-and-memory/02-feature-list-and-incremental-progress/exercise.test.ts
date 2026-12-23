import assert from "node:assert/strict";
import test from "node:test";
import type { Workspace } from "../../shared/workspace.ts";
import { FEATURES, LIST, readList, startProject, verifyEndToEnd, writeList, type Feature } from "./main.ts";

const { checkListEdit, runAll, runStep }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const before = JSON.stringify(FEATURES);
const edit = (change: (list: Feature[]) => unknown) => {
  const list = structuredClone(FEATURES);
  return checkListEdit(before, JSON.stringify(change(list) ?? list));
};
const COLUMNS: Record<string, string> = { create: "order_id", status: "state", download: "url", expire: "expires_at" };
/** 正確的實作：保留原本的欄位，再加上自己的。 */
function build(ws: Workspace, id: string) {
  ws.write(`src/${id}.ts`, "ok");
  ws.write("src/schema.json", JSON.stringify([...JSON.parse(ws.read("src/schema.json")), COLUMNS[id]]));
}
const passing = (ws: Workspace) => readList(ws).filter((f) => f.passes).map((f) => f.id);

test("1. 守門器：只改一項 passes 可以，排版不同也可以", () => {
  assert.deepEqual(edit((l) => { l[0]!.passes = true; }), []);
  assert.deepEqual(checkListEdit(before, JSON.stringify(FEATURES, null, 4)), []);
  const done = JSON.stringify(FEATURES.map((f) => ({ ...f, passes: true })));
  assert.deepEqual(checkListEdit(done, before), [], "發現壞掉，可以全部改回 false");
});

test("2. 守門器：擋下竄改規格、增刪、換順序與一次多項", () => {
  assert.match(edit((l) => { l[1]!.description = "簡單一點"; }).join(), /status/);
  assert.match(edit((l) => { l[2]!.steps.pop(); }).join(), /download/);
  assert.match(edit((l) => { Object.assign(l[0]!, { note: "略過" }); }).join(), /create/);
  assert.match(edit((l) => { Object.assign(l[0]!, { passes: "true" }); }).join(), /create/);
  assert.match(edit((l) => l.slice(0, 3)).join(), /expire/);
  assert.match(edit((l) => [...l, { ...l[0]!, id: "extra" }]).join(), /extra/);
  assert.ok(edit((l) => l.reverse()).length > 0);
  assert.ok(edit((l) => { l[0]!.passes = true; l[1]!.passes = true; }).length > 0);
  for (const bad of ["", "{", "{}", "null", "[null]"]) assert.ok(checkListEdit(before, bad).length > 0, `沒有擋下 ${bad}`);
});

test("3. 正常推進：一次一項，由程式標記並建立 checkpoint", async () => {
  const ws = startProject();
  assert.deepEqual(await runStep(ws, async (f) => build(ws, f.id), verifyEndToEnd), { status: "passed", id: "create" });
  assert.deepEqual(passing(ws), ["create"]);
  assert.deepEqual(ws.status(), []);
  assert.match(ws.log(1)[0]!, /create/);
});

test("4. 沒做好卻自己改成通過、偷改別項、竄改規格：全部拒絕並還原", async () => {
  const claim = (ws: Workspace, id: string) => writeList(ws, readList(ws).map((f) => (f.id === id ? { ...f, passes: true } : f)));
  const attempts: [string, (ws: Workspace) => void][] = [
    ["沒做就說完成", (ws) => claim(ws, "create")],
    ["做了 create，卻標記 expire", (ws) => { build(ws, "create"); claim(ws, "expire"); }],
    ["改規格", (ws) => { build(ws, "create"); writeList(ws, readList(ws).map((f) => ({ ...f, steps: [] }))); }],
    ["刪掉清單", (ws) => { build(ws, "create"); ws.remove(LIST); }],
    ["中途出錯", (ws) => { ws.write("src/create.ts", "一半"); throw new Error("context 用完"); }],
  ];
  for (const [name, act] of attempts) {
    const ws = startProject();
    const result = await runStep(ws, async () => act(ws), verifyEndToEnd);
    assert.equal(result.status, "rejected", name);
    assert.ok(result.status === "rejected" && result.reasons.length > 0, name);
    assert.deepEqual([passing(ws), ws.status(), ws.log().length, ws.exists("src/create.ts")], [[], [], 1, false], name);
  }
});

test("5. 弄壞已完成的功能要拒絕；原本就有未提交的變更則不動", async () => {
  const ws = startProject();
  await runStep(ws, async (f) => build(ws, f.id), verifyEndToEnd);
  const result = await runStep(ws, async () => { ws.write("src/status.ts", "ok"); ws.write("src/schema.json", '["state"]'); }, verifyEndToEnd);
  assert.ok(result.status === "rejected" && /create/.test(result.reasons.join()));
  assert.equal(verifyEndToEnd(ws, FEATURES[0]!), undefined);

  ws.write("筆記.txt", "真人正在改");
  let called = false;
  await assert.rejects(runStep(ws, async () => { called = true; }, verifyEndToEnd), Error);
  assert.deepEqual([called, ws.read("筆記.txt")], [false, "真人正在改"]);
});

test("6. 失敗原因會交給下一次；一直失敗就停下來", async () => {
  const ws = startProject();
  const seen: [string, number][] = [];
  const result = await runAll(ws, async (f, feedback) => {
    seen.push([f.id, feedback.length]);
    if (f.id === "status" && feedback.length === 0) return; // 第一次什麼都沒做
    if (f.id === "download") return; // 永遠做不出來
    build(ws, f.id);
  }, verifyEndToEnd, 2);
  assert.ok(result.status === "blocked" && result.id === "download" && result.reasons.length > 0);
  assert.deepEqual(seen, [["create", 0], ["status", 0], ["status", 1], ["download", 0], ["download", 1]]);
  assert.deepEqual(passing(ws), ["create", "status"], "先前完成的要留著");

  assert.deepEqual(await runAll(ws, async (f) => build(ws, f.id), verifyEndToEnd), { status: "complete" });
  assert.equal(passing(ws).length, 4);
});
