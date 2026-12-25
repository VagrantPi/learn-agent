import type { Advice, Limits, Need, Reason } from "./exercise.ts";

export function advise(need: Need, limits: Limits): Advice {
  const { gap, knowledge } = need;
  const check = (name: string, value: number, min: number) => {
    if (!Number.isInteger(value) || value < min) throw new Error(`${name} 要是 ${min} 以上的整數`);
  };
  check("tokens", knowledge.tokens, gap === "behavior" ? 0 : 1);
  check("updatesPerMonth", knowledge.updatesPerMonth, 0);
  check("specChangesPerMonth", need.specChangesPerMonth, 0);
  check("examples", need.examples, 0);
  check("evalCases", need.evalCases, 0);
  check("promptTokens", limits.promptTokens, 1);
  check("minExamples", limits.minExamples, 1);
  check("minEvalCases", limits.minEvalCases, 1);
  check("maxSpecChanges", limits.maxSpecChanges, 0);

  const advice: Advice = { steps: ["prompt"], rejected: [], missing: [] };
  const decide = (method: "retrieval" | "fine-tuning", rules: [Reason, boolean][]) => {
    const reasons = rules.filter(([, applies]) => applies).map(([reason]) => reason);
    if (reasons.length === 0) advice.steps.push(method);
    else advice.rejected.push({ method, reasons });
    return reasons;
  };

  const behavior = gap === "behavior";
  decide("retrieval", [
    ["no-missing-facts", behavior],
    ["fits-in-prompt", !behavior && knowledge.tokens <= limits.promptTokens && !knowledge.perUserAccess],
  ]);
  const facts = gap === "facts";
  const against = decide("fine-tuning", [
    ["only-facts-missing", facts],
    ["facts-change", facts && knowledge.updatesPerMonth > 0],
    ["needs-access-control", facts && knowledge.perUserAccess],
    ["prompt-not-tried", !need.promptTried],
    ["spec-changing", need.specChangesPerMonth > limits.maxSpecChanges],
    ["training-not-allowed", !need.mayTrainOnData],
    ["too-few-examples", need.examples < limits.minExamples],
    ["too-few-evals", need.evalCases < limits.minEvalCases],
  ]);

  if (need.evalCases < limits.minEvalCases) advice.missing.push({ what: "eval-cases", short: limits.minEvalCases - need.evalCases });
  const onlyCounts = against.every((reason) => reason === "too-few-examples" || reason === "too-few-evals");
  if (onlyCounts && need.examples < limits.minExamples) advice.missing.push({ what: "examples", short: limits.minExamples - need.examples });
  return advice;
}
