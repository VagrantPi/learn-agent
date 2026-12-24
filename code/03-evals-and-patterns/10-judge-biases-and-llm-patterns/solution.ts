import type { Audit, Candidate, Comparison, Judge, Slot, Warning } from "./exercise.ts";

const isSlot = (value: unknown): value is Slot => value === "first" || value === "second" || value === "tie";

export async function comparePair(judge: Judge, a: Candidate, b: Candidate): Promise<Comparison> {
  if (a.id === b.id) throw new Error("兩個候選的 id 相同");
  const picks: Slot[] = [];
  const winners: (string | null)[] = [];
  for (const [first, second] of [[a, b], [b, a]] as const) {
    let pick: unknown;
    try {
      pick = await judge(first.text, second.text);
    } catch {
      pick = undefined;
    }
    if (!isSlot(pick)) return { result: "error", winnerId: null, needsHuman: true, picks };
    picks.push(pick);
    winners.push(pick === "tie" ? null : pick === "first" ? first.id : second.id); // 馬上換回候選的 id
  }
  const same = winners[0] === winners[1];
  if (same && winners[0] !== null) return { result: "win", winnerId: winners[0]!, needsHuman: false, picks };
  return { result: "tie_or_inconsistent", winnerId: null, needsHuman: !same, picks };
}

export function biasWarnings(
  { a, b, winnerId, judgeModel }: { a: Candidate; b: Candidate; winnerId: string | null; judgeModel: string },
  families: Readonly<Record<string, string>>,
  maxRatio: number,
): Warning[] {
  if (!Number.isFinite(maxRatio) || maxRatio < 1) throw new Error("maxRatio 必須大於等於 1");
  if (winnerId !== null && winnerId !== a.id && winnerId !== b.id) throw new Error("勝方不是候選之一");
  const warnings: Warning[] = [];
  const length = (c: Candidate) => [...c.text].length;
  if (winnerId !== null) {
    const [won, lost] = winnerId === a.id ? [a, b] : [b, a];
    if (length(won) > length(lost) * maxRatio) warnings.push("longer_won");
  }
  const familyOf = (model: string) => (Object.hasOwn(families, model) ? families[model] : undefined);
  const judgeFamily = familyOf(judgeModel);
  const others = [familyOf(a.model), familyOf(b.model)];
  if (judgeFamily !== undefined && others.includes(judgeFamily)) warnings.push("same_family");
  if ([judgeFamily, ...others].includes(undefined)) warnings.push("unknown_family");
  return warnings;
}

export function auditPosition(comparisons: Comparison[], maxGap: number): Audit {
  if (!Number.isInteger(maxGap) || maxGap < 0) throw new Error("maxGap 必須是 0 以上的整數");
  const valid = comparisons.filter((c) => c.result !== "error");
  const count = (slot: Slot) => valid.flatMap((c) => c.picks).filter((p) => p === slot).length;
  const first = count("first"), second = count("second");
  return {
    first,
    second,
    inconsistent: valid.filter((c) => c.needsHuman).length,
    errors: comparisons.length - valid.length,
    suspectPosition: Math.abs(first - second) > maxGap,
  };
}
