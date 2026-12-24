import type { Alignment, Example, Label, Rules, Splits } from "./exercise.ts";

export function split(examples: Example[], trainPercent: number, devPercent: number): Splits {
  if (![trainPercent, devPercent].every((n) => Number.isInteger(n) && n > 0) || trainPercent + devPercent >= 100) throw new Error("百分比不合理，至少要留一些給 test");
  const ids = new Set<string>();
  const inputs = new Set<string>();
  for (const { id, input } of examples) {
    if (ids.has(id)) throw new Error(`id 重複：${id}`);
    if (inputs.has(input.trim())) throw new Error(`內容和前面的案例相同：${id}`);
    ids.add(id);
    inputs.add(input.trim());
  }

  const place = new Map<string, keyof Splits>();
  for (const label of ["pass", "fail"] as const) {
    const group = examples.filter((e) => e.human === label);
    const train = Math.floor((group.length * trainPercent) / 100);
    const dev = Math.floor((group.length * devPercent) / 100);
    group.forEach((e, i) => place.set(e.id, i < train ? "train" : i < train + dev ? "dev" : "test"));
  }
  const pick = (name: keyof Splits) => examples.filter((e) => place.get(e.id) === name).map((e) => ({ ...e }));
  return { train: pick("train"), dev: pick("dev"), test: pick("test") };
}

export function findLeaks(splits: Splits, promptIds: string[]): string[] {
  const allowed = new Set(splits.train.map((e) => e.id));
  return [...new Set(promptIds)].filter((id) => !allowed.has(id));
}

function parse(reply: string | undefined): Label | null {
  try {
    const { verdict, critique } = JSON.parse(reply ?? "") as { verdict?: unknown; critique?: unknown };
    if (typeof critique !== "string" || critique.trim() === "") return null;
    return verdict === "pass" || verdict === "fail" ? verdict : null;
  } catch {
    return null; // 不是 JSON，或是 null
  }
}

export function align(examples: Example[], replies: Record<string, string>): Alignment {
  const extra = Object.keys(replies).find((id) => !examples.some((e) => e.id === id));
  if (extra !== undefined) throw new Error(`沒有這個案例：${extra}`);

  const result: Alignment = { bothPass: [], bothFail: [], falseAccept: [], falseReject: [], invalid: [] };
  for (const { id, human } of examples) {
    const judged = parse(replies[id]);
    if (judged === null) result.invalid.push(id);
    else if (judged === human) result[human === "pass" ? "bothPass" : "bothFail"].push(id);
    else result[human === "fail" ? "falseAccept" : "falseReject"].push(id);
  }
  return result;
}

export function verdict({ bothPass, bothFail, falseAccept, falseReject, invalid }: Alignment, { minPerLabel, maxFalseAccept, maxFalseReject }: Rules) {
  if (!Number.isInteger(minPerLabel) || minPerLabel < 1) throw new Error("minPerLabel 必須是正整數");
  if (![maxFalseAccept, maxFalseReject].every((n) => n >= 0 && n <= 100)) throw new Error("上限必須在 0 到 100 之間");
  if (invalid.length > 0) return "fix_format";
  const good = bothPass.length + falseReject.length;
  const bad = bothFail.length + falseAccept.length;
  if (good < minPerLabel || bad < minPerLabel) return "need_more_labels";
  const tooMany = falseAccept.length * 100 > maxFalseAccept * bad || falseReject.length * 100 > maxFalseReject * good;
  return tooMany ? "unreliable" : "reliable";
}
