import { VAGUE_WORDS, type Calibration, type Result, type Sample } from "./exercise.ts";
import type { Contract } from "./main.ts";

const blank = (text: string) => text.trim() === "";
const repeated = (items: string[]) => [...new Set(items.filter((item, i) => items.indexOf(item) !== i))];

export function checkContract({ deliverables, criteria }: Contract): string[] {
  const problems: string[] = [];
  if (deliverables.length === 0) problems.push("沒有任何交付項目");
  if (criteria.length === 0) problems.push("沒有任何驗收標準");
  if (deliverables.some(blank)) problems.push("交付項目不可以是空白");
  for (const name of repeated(deliverables)) problems.push(`交付項目重複：${name}`);
  for (const id of repeated(criteria.map((c) => c.id))) problems.push(`標準的 id 重複：${id}`);

  for (const c of criteria) {
    for (const field of ["id", "covers", "action", "expected"] as const) if (blank(c[field])) problems.push(`${c.id}：${field} 不可以是空白`);
    if (!blank(c.covers) && !deliverables.includes(c.covers)) problems.push(`${c.id}：「${c.covers}」不在交付項目裡`);
    const claim = c.expected.replace(/「[^」]*」/g, "");
    const vague = VAGUE_WORDS.filter((word) => claim.includes(word));
    if (vague.length) problems.push(`${c.id}：「${vague.join("、")}」無法驗證，請寫出看得到的結果`);
  }
  for (const name of deliverables) if (!criteria.some((c) => c.covers === name)) problems.push(`「${name}」沒有任何標準`);
  return problems;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
}

export function sealContract(contract: Contract): Readonly<Contract> {
  const problems = checkContract(contract);
  if (problems.length) throw new Error(`契約還不能開工：${problems.join("；")}`);
  return deepFreeze(structuredClone(contract));
}

export function gradeSprint({ criteria }: Readonly<Contract>, results: Result[]): { passed: boolean; failures: string[] } {
  const failures = criteria.flatMap(({ id }) => {
    const found = results.filter((r) => r.id === id);
    if (found.length === 0) return [`${id}：沒有驗收結果`];
    if (found.length > 1) return [`${id}：有 ${found.length} 筆結果，不知道該相信哪一筆`];
    const { passed, evidence } = found[0]!;
    if (passed !== true) return [`${id}：沒有通過。${evidence}`];
    return blank(evidence) ? [`${id}：說通過，但沒有寫看到什麼`] : [];
  });
  for (const r of results) if (!criteria.some((c) => c.id === r.id)) failures.push(`${r.id}：契約裡沒有這一條`);
  return { passed: failures.length === 0, failures };
}

export async function calibrate<T>(samples: Sample<T>[], evaluate: (output: T) => Promise<string>, limits: { falseAccepts: number; falseRejects: number }): Promise<Calibration> {
  for (const label of ["pass", "fail"]) if (!samples.some((s) => s.human === label)) throw new Error(`樣本裡沒有真人判定為 ${label} 的成果`);
  const twice = repeated(samples.map((s) => s.id));
  if (twice.length) throw new Error(`樣本 id 重複：${twice.join("、")}`);

  const falseAccepts: string[] = [];
  const falseRejects: string[] = [];
  const errors: string[] = [];
  for (const { id, output, human } of samples) {
    let said: string | undefined;
    try {
      said = await evaluate(structuredClone(output));
    } catch {}
    if (said !== "pass" && said !== "fail") errors.push(id);
    else if (said === "pass" && human === "fail") falseAccepts.push(id);
    else if (said === "fail" && human === "pass") falseRejects.push(id);
  }
  const trusted = errors.length === 0 && falseAccepts.length <= limits.falseAccepts && falseRejects.length <= limits.falseRejects;
  return { falseAccepts, falseRejects, errors, trusted };
}
