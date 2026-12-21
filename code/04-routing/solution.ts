import type { Case, Classify, Rule } from "./exercise.ts";

export async function evaluate(classify: Classify, cases: Case[]) {
  if (cases.length === 0) throw new Error("沒有測試案例");
  const results = await Promise.all(cases.map(async (c) => ({ ...c, actual: await classify(c.message) })));
  const mistakes = results.filter((r) => r.actual !== r.expected);
  return { accuracy: 1 - mistakes.length / cases.length, mistakes };
}

export function rulesFirst(rules: Rule[], fallback: Classify): Classify {
  return async (message) => {
    const matched = new Set(rules.filter((r) => r.pattern.test(message)).map((r) => r.category));
    const [only] = matched;
    return matched.size === 1 && only !== undefined ? only : fallback(message);
  };
}
