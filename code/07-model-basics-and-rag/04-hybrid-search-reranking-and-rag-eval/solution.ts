import type { Candidate, Diagnosis, Passage, RankJob, Ranking, Run } from "./exercise.ts";

const byId = (a: string, b: string) => (a < b ? -1 : 1);

export function rank({ candidates, depth, topK, rerank }: RankJob): Ranking {
  for (const n of [depth, topK, ...(rerank ? [rerank.limit] : [])]) if (!Number.isInteger(n) || n < 1) throw new Error("depth、topK、limit 要是 1 以上的整數");
  const texts = new Map<string, string>();
  for (const c of candidates) {
    if (!c.id.trim() || texts.has(c.id)) throw new Error(`id 是空白或重複：${c.id}`);
    for (const score of [c.lexical, c.semantic]) if (!Number.isFinite(score) || score < 0) throw new Error(`${c.id} 的分數要是 0 以上的有限數字`);
    texts.set(c.id, c.text);
  }

  const points = new Map<string, number>();
  const list = (key: "lexical" | "semantic") => candidates.filter((c: Candidate) => c[key] > 0).sort((a, b) => b[key] - a[key] || byId(a.id, b.id)).slice(0, depth);
  for (const names of [list("lexical"), list("semantic")]) names.forEach(({ id }, place) => points.set(id, (points.get(id) ?? 0) + depth - place));
  const considered = [...points].sort(([a, x], [b, y]) => y - x || byId(a, b)).map(([id]) => id);

  let order = considered;
  if (rerank && considered.length > 0) {
    const sent = considered.slice(0, rerank.limit);
    const scores = new Map<string, number>();
    const reply = rerank.score(sent.map((id) => ({ id, text: texts.get(id)! })));
    for (const { id, score } of reply) {
      if (!sent.includes(id) || scores.has(id) || !Number.isFinite(score)) throw new Error(`reranker 回傳了不合法的結果：${id}`);
      scores.set(id, score);
    }
    if (scores.size !== sent.length) throw new Error("reranker 漏掉了段落");
    order = [...sent.toSorted((a, b) => scores.get(b)! - scores.get(a)!), ...considered.slice(rerank.limit)];
  }
  return { considered: [...considered], results: order.slice(0, topK).map((id): Passage => ({ id, text: texts.get(id)! })) };
}

export function diagnose({ relevant, ranking, citations }: Run): Diagnosis {
  const wanted = [...new Set(relevant)];
  const texts = new Map(ranking.results.map((p) => [p.id, p.text]));
  const found = wanted.filter((id) => texts.has(id));
  const notFound = wanted.filter((id) => !texts.has(id) && !ranking.considered.includes(id));
  const cutOff = wanted.filter((id) => !texts.has(id) && ranking.considered.includes(id));
  const good = citations.filter(({ id, quote }) => quote.trim() !== "" && texts.get(id)?.includes(quote.trim()));
  const badCitations = citations.length - good.length;
  const cited = found.filter((id) => good.some((c) => c.id === id));
  const coverage = found.length === 0 ? null : cited.length / found.length;
  return {
    hit: wanted.length === 0 ? null : found.length > 0,
    recall: wanted.length === 0 ? null : found.length / wanted.length,
    notFound,
    cutOff,
    coverage,
    badCitations,
    layer: notFound.length ? "search" : cutOff.length ? "ranking" : badCitations || (coverage ?? 1) < 1 ? "generation" : "ok",
  };
}
