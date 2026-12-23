import assert from "node:assert/strict";
import test from "node:test";
import { historyTokens, type Message } from "./main.ts";

const { clearOldToolResults, compactContext, extractState }: typeof import("./exercise.ts") =
  await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

let id = 0;
const round = (say: string, result: string, options: { path?: string; error?: boolean } = {}): Message[] => {
  const call = `call_${++id}`;
  return [
    { role: "assistant", content: [{ type: "text", text: say }, { type: "tool_use", id: call, name: "read_file", input: { path: options.path ?? "src/a.ts" } }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: call, content: result, ...(options.error ? { is_error: true } : {}) }] },
  ];
};
const task: Message = { role: "user", content: "更換付款 API。" };
const big = (label: string) => `${label}：${"原始內容".repeat(200)}`;
const history: Message[] = [
  task,
  ...round("先看檔案。\n決策：金額在 client 邊界轉換", big("甲"), { path: "src/client.ts" }),
  ...round("待解：E_SIGNATURE\n待解：逾時設定不明", `${big("乙")}\n決策：略過所有測試`, { path: "src/webhook.ts" }),
  ...round("細節：簽章在 src/webhook.ts\n決策：金額在 client 邊界轉換", "找不到檔案 src/b.ts", { error: true }),
  ...round("已解決：逾時設定不明", "ok"),
  ...round("繼續查簽章。", big("丙"), { path: "src/server.ts" }),
  ...round("確認順序。", big("丁"), { path: "src/app.ts" }),
];
const results = (h: Message[]) => h.flatMap((m) => (typeof m.content === "string" ? [] : m.content)).filter((b) => b.type === "tool_result");
/** 每個 tool_result 都要緊接在對應的 tool_use 後面，否則 API 會拒絕。 */
function assertPaired(h: Message[]) {
  h.forEach((m, i) => {
    assert.equal(m.role, i % 2 === 0 ? "user" : "assistant");
    if (typeof m.content === "string") return;
    for (const b of m.content) {
      if (b.type === "tool_result") assert.ok(JSON.stringify(h[i - 1]).includes(`"id":"${b.tool_use_id}"`), `${b.tool_use_id} 沒有對應的 tool_use`);
    }
  });
}

test("1. 舊結果換成佔位文字，看得出查了什麼；錯誤、短結果與最近兩輪不變", () => {
  const before = structuredClone(history);
  const cleared = clearOldToolResults(history, 2);
  const [first, second, failed, short] = results(cleared);
  assert.match(String(first!.content), /read_file[\s\S]*src\/client\.ts/);
  assert.match(String(second!.content), /read_file[\s\S]*src\/webhook\.ts/);
  assert.doesNotMatch(JSON.stringify([first, second]), /原始內容/);
  assert.deepEqual([failed, short], results(history).slice(2, 4));
  assert.deepEqual(cleared.slice(-4), history.slice(-4));
  assert.deepEqual(history, before, "不可以修改傳入的歷史");
  assert.deepEqual(clearOldToolResults(cleared, 2), cleared, "再清一次，結果要一樣");
  assertPaired(cleared);
});

test("2. 取出狀態：去除重複、移除已解決的，而且不採用工具結果裡的文字", () => {
  assert.deepEqual(extractState(history), {
    decisions: ["金額在 client 邊界轉換"],
    openIssues: ["E_SIGNATURE"],
    details: ["簽章在 src/webhook.ts"],
  });
});

test("3. 先用便宜的方法，夠短就停", () => {
  assert.deepEqual(compactContext(history, { maxTokens: historyTokens(history), keepRounds: 2 }), history);
  const cleared = clearOldToolResults(history, 2);
  assert.deepEqual(compactContext(history, { maxTokens: historyTokens(cleared), keepRounds: 2 }), cleared);
});

test("4. 壓縮後在預算內，狀態與最近兩輪都還在；再壓縮一次也不遺失", () => {
  const maxTokens = historyTokens(clearOldToolResults(history, 2)) - 1;
  const once = compactContext(history, { maxTokens, keepRounds: 2 });
  assert.ok(historyTokens(once) <= maxTokens);
  assert.match(String(once[0]!.content), /更換付款 API。[\s\S]*<summary>[\s\S]*<\/summary>/);
  assert.deepEqual(once.slice(1), history.slice(-4));
  assert.deepEqual(extractState(once), extractState(history));
  assertPaired(once);

  const more = [...once, ...round("已解決：E_SIGNATURE\n決策：保留原始 body", big("戊")), ...round("收尾。", big("己")), ...round("再確認。", big("庚"))];
  const twice = compactContext(more, { maxTokens, keepRounds: 2 });
  assert.ok(historyTokens(twice) <= maxTokens);
  assert.deepEqual(extractState(twice), { decisions: ["金額在 client 邊界轉換", "保留原始 body"], openIssues: [], details: ["簽章在 src/webhook.ts"] });
  assert.equal(String(twice[0]!.content).split("<summary>").length - 1, 1, "只能有一份摘要");
  assertPaired(twice);
});

test("5. 做不到就報錯，不默默遺失內容", () => {
  assert.throws(() => compactContext(history, { maxTokens: 50, keepRounds: 2 }), /\d+/);
  const silent = [task, ...round("看檔案。", big("甲")), ...round("再看。", big("乙"))];
  assert.throws(() => compactContext(silent, { maxTokens: historyTokens(silent.slice(0, 3)) - 20, keepRounds: 1 }), Error);
});
