import assert from "node:assert/strict";
import test from "node:test";
import type { Candidate, Passage, RankJob, Run } from "./exercise.ts";

const { rank, diagnose }: typeof import("./exercise.ts") = await import(process.env.SOLUTION ? "./solution.ts" : "./exercise.ts");

const c = (id: string, lexical: number, semantic: number): Candidate => ({ id, text: `${id} 的內容`, lexical, semantic });
const run = (candidates: Candidate[], change: Partial<RankJob> = {}) => rank({ candidates, depth: 5, topK: 10, ...change });
/** 依指定的分數重排，並記下收到的段落。 */
const scorer = (scores: Record<string, number>) => {
  const received: Passage[][] = [];
  const score = (passages: Passage[]) => {
    received.push(structuredClone(passages));
    return passages.map(({ id }) => ({ id, score: scores[id] ?? 0 })).reverse();
  };
  return { received, score };
};

test("1. 只看名次，分數的大小不影響", () => {
  const small = [c("a", 9, 0), c("b", 5, 0.8), c("d", 0, 0.9)];
  const large = [c("a", 9000, 0), c("b", 5, 0.8), c("d", 0, 0.9)];
  assert.deepEqual(run(small).considered, ["b", "a", "d"], "b 在兩份名單都是第二名：4 + 4，贏過 5 + 0");
  assert.deepEqual(run(large).considered, run(small).considered, "兩種分數的單位不同，不可以直接相加");
  const fourth = [c("a", 9, 0), c("e", 8, 0), c("f", 7, 0), c("b", 6, 0.6), c("g", 0, 0.9), c("h", 0, 0.8), c("i", 0, 0.7)];
  assert.deepEqual(run(fourth).considered.slice(0, 3), ["a", "g", "b"], "b 在兩份名單都是第四名：2 + 2，輸給 5 + 0");
  assert.deepEqual(run(small).results[0], { id: "b", text: "b 的內容" }, "結果只有 id 和 text");
});

test("2. 沒有命中的不列入，每份名單最多取 depth 名", () => {
  assert.deepEqual(run([c("a", 0, 0), c("b", 1, 0)]).considered, ["b"], "兩種分數都是 0，就是沒有找到");
  const three = [c("a", 9, 0), c("b", 8, 0), c("d", 7, 0), c("e", 0, 0.1)];
  assert.deepEqual(run(three, { depth: 2 }).considered, ["a", "e", "b"], "d 是第三名，depth 2 收不到它");
});

test("3. 同分時順序固定，和輸入的順序無關", () => {
  const list = [c("b", 3, 0), c("a", 3, 0), c("z", 0, 0.5), c("y", 0, 0.4)];
  assert.deepEqual(run(list).considered, ["a", "z", "b", "y"]);
  assert.deepEqual(run(list.toReversed()).considered, ["a", "z", "b", "y"], "資料庫回傳的順序不可以影響結果");
  assert.deepEqual(run([c("z", 3, 0), c("a", 0, 0.5)]).considered, ["a", "z"], "總分相同時也用 id 決定，不是關鍵字的優先");
  assert.deepEqual(run([c("a", 3, 0), c("B", 3, 0)]).considered, ["B", "a"], "用 < 比較，不要用 localeCompare");
});

test("4. 只有前 limit 名送去重排，其他接在後面", () => {
  const list = [c("a", 9, 0), c("b", 8, 0), c("d", 7, 0), c("e", 6, 0)];
  const { received, score } = scorer({ a: -2, b: -1, d: 5, e: 99 });
  const result = run(list, { rerank: { limit: 3, score } });
  assert.deepEqual(result.results.map((p) => p.id), ["d", "b", "a", "e"], "e 沒有送去重排，留在最後");
  assert.deepEqual(result.considered, ["a", "b", "d", "e"], "considered 是重排之前的順序");
  assert.deepEqual(received, [[{ id: "a", text: "a 的內容" }, { id: "b", text: "b 的內容" }, { id: "d", text: "d 的內容" }]], "只呼叫一次，只給 id 和 text");
  assert.deepEqual(run(list, { topK: 1, rerank: { limit: 3, score } }).results.map((p) => p.id), ["d"], "先重排，再取前 topK 段");
  assert.deepEqual(run(list, { rerank: { limit: 9, score: scorer({}).score } }).results.map((p) => p.id), ["a", "b", "d", "e"], "重排同分時，維持融合後的順序");
});

test("5. 沒有候選時回傳空的結果，而且不呼叫 reranker", () => {
  const rerank = { limit: 3, score: () => assert.fail("沒有候選，不可以呼叫 reranker") };
  assert.deepEqual(run([], { rerank }), { considered: [], results: [] });
  assert.deepEqual(run([c("a", 0, 0)], { rerank }), { considered: [], results: [] });
});

test("6. 不合法的輸入，以及 reranker 亂回的結果，都要拒絕", () => {
  const good = [c("a", 1, 0), c("b", 0, 1)];
  assert.equal(run(good).results.length, 2);
  for (const n of [0, -1, 1.5, NaN]) {
    assert.throws(() => run(good, { depth: n }), `應該拒絕 depth ${n}`);
    assert.throws(() => run(good, { topK: n }), `應該拒絕 topK ${n}`);
    assert.throws(() => run([], { rerank: { limit: n, score: () => [] } }), `應該拒絕 limit ${n}`);
  }
  for (const list of [[c("a", 1, 0), c("a", 0, 1)], [c(" ", 1, 0)], [c("a", -1, 0)], [c("a", 0, NaN)], [c("a", Infinity, 0)]]) assert.throws(() => run(list), `應該拒絕 ${JSON.stringify(list)}`);
  const replies: Record<string, { id: string; score: number }[]> = {
    漏掉一段: [{ id: "a", score: 1 }],
    重複: [{ id: "a", score: 1 }, { id: "a", score: 2 }],
    重複又多一筆: [{ id: "a", score: 1 }, { id: "b", score: 1 }, { id: "a", score: 2 }],
    多出沒給過的: [{ id: "a", score: 1 }, { id: "b", score: 1 }, { id: "secret", score: 9 }],
    換成沒給過的: [{ id: "a", score: 1 }, { id: "secret", score: 9 }],
    分數不是數字: [{ id: "a", score: NaN }, { id: "b", score: 1 }],
  };
  for (const [name, reply] of Object.entries(replies)) assert.throws(() => run(good, { rerank: { limit: 5, score: () => reply } }), `reranker 的結果${name}，應該拒絕`);
});

test("7. 不修改輸入，reranker 改掉收到的內容也沒有影響", () => {
  const list = [c("b", 1, 0), c("a", 2, 0)];
  const before = structuredClone(list);
  Object.freeze(list);
  const score = (passages: Passage[]) => {
    const reply = passages.map(({ id }) => ({ id, score: 1 }));
    for (const p of passages) p.text = "被改掉";
    passages.length = 0;
    return reply;
  };
  const result = run(list, { rerank: { limit: 5, score } });
  assert.deepEqual(result.results.map((p) => p.text), ["a 的內容", "b 的內容"], "交給 reranker 的要是複本");
  result.results[0]!.text = "改結果";
  assert.deepEqual(list, before);
});

const ranking = { considered: ["a", "b", "d"], results: [{ id: "a", text: "七天內可退。生鮮除外。" }, { id: "b", text: "金卡免運費。" }] };
const check = (change: Partial<Run>) => diagnose({ relevant: ["a"], ranking, citations: [{ id: "a", quote: "生鮮除外" }], ...change });

test("8. 分得出沒找到和被切掉，最早出錯的一層優先", () => {
  assert.deepEqual(check({}), { hit: true, recall: 1, notFound: [], cutOff: [], coverage: 1, badCitations: 0, layer: "ok" });
  assert.deepEqual(check({ relevant: ["x", "d", "a", "d"] }), { hit: true, recall: 1 / 3, notFound: ["x"], cutOff: ["d"], coverage: 1, badCitations: 0, layer: "search" }, "重複的 d 只算一次");
  assert.equal(check({ relevant: ["d", "a"], citations: [] }).layer, "ranking", "段落被切掉了，不能先怪模型沒引用");
  assert.deepEqual(check({ relevant: ["d"], citations: [] }), { hit: false, recall: 0, notFound: [], cutOff: ["d"], coverage: null, badCitations: 0, layer: "ranking" }, "沒有交給模型的段落，不能算它沒引用");
});

test("9. 段落給了，模型沒用或亂引用，才是生成的問題", () => {
  assert.deepEqual(check({ relevant: ["a", "b"] }), { hit: true, recall: 1, notFound: [], cutOff: [], coverage: 0.5, badCitations: 0, layer: "generation" });
  for (const bad of [{ id: "a", quote: "生鮮也能退" }, { id: "d", quote: "生鮮除外" }, { id: "b", quote: "生鮮除外" }, { id: "a", quote: " " }]) {
    const result = check({ citations: [{ id: "a", quote: "七天內可退" }, bad] });
    assert.deepEqual([result.coverage, result.badCitations, result.layer], [1, 1, "generation"], `不正確的引用：${JSON.stringify(bad)}`);
    assert.equal(check({ citations: [bad] }).coverage, 0, "只有不正確的引用，等於沒有引用");
  }
  assert.equal(check({ citations: [{ id: "a", quote: " 生鮮除外 " }] }).layer, "ok", "前後的空白不算錯");
  assert.equal(check({ citations: [{ id: "a", quote: "生鮮除外" }, { id: "b", quote: "金卡免運費" }] }).layer, "ok", "多引用一段真的存在的內容，不算錯");
});

test("10. 沒有標準答案的題目，不可以硬算成 0 分或滿分", () => {
  assert.deepEqual(check({ relevant: [], citations: [] }), { hit: null, recall: null, notFound: [], cutOff: [], coverage: null, badCitations: 0, layer: "ok" });
  assert.equal(check({ relevant: [], citations: [{ id: "a", quote: "編的" }] }).layer, "generation", "資料庫沒有答案，模型卻編了引用");
  const input: Run = { relevant: ["b", "a"], ranking: structuredClone(ranking), citations: [{ id: "a", quote: "生鮮除外" }] };
  const before = structuredClone(input);
  diagnose(input);
  assert.deepEqual(input, before, "不可以修改 run");
});
