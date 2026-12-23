import { approxTokens } from "../../shared/tokens.ts";
import type { Assembled, Library, Task } from "./exercise.ts";
import { rulesFor } from "./main.ts";

const section = (name: string, lines: string[]) => (lines.length ? [`<${name}>\n${lines.join("\n")}\n</${name}>`] : []);

export async function assembleContext(task: Task, library: Library, maxTokens: number, maxExamples = 2): Promise<Assembled> {
  const unknown = task.preload.filter((id) => !library.refs.some((r) => r.id === id));
  if (unknown.length) throw new Error(`沒有這些文件：${unknown.join("、")}`);

  const rules = rulesFor(library.rules, task.topics);
  const index = library.refs.map((r) => `- ${r.id}：${r.title}`);
  const examples = library.examples
    .filter((e) => task.topics.includes(e.topic))
    .filter((e, i, all) => all.findIndex((other) => other.kind === e.kind) === i)
    .slice(0, maxExamples);
  const docs = await Promise.all(task.preload.map(async (id) => ({ id, body: await library.load(id) })));

  const render = () =>
    [
      ...section("instructions", rules),
      ...section("examples", examples.map((e) => e.text)),
      ...section("document_index", index),
      ...section("documents", docs.map((d) => `${d.id}\n${d.body}`)),
    ].join("\n\n");

  // 每捨棄一項就重新量一次，直到放得下
  const dropped: string[] = [];
  while (approxTokens(render()) > maxTokens) {
    const removed = examples.pop()?.kind ?? docs.pop()?.id;
    if (removed === undefined) throw new Error(`規則和索引就需要約 ${approxTokens(render())} tokens，超過上限 ${maxTokens}`);
    dropped.push(removed);
  }
  return { system: render(), loaded: docs.map((d) => d.id), dropped };
}
