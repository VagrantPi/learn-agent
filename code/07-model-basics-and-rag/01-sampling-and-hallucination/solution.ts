// 參考解答。

export type Candidate = { token: string; weight: number };
export type Options = { temperature: number; topK?: number; topP?: number };
export type Chance = { token: string; probability: number };

const need = (ok: boolean, message: string): void => { if (!ok) throw new Error(message); };

const normalize = (list: Chance[]): Chance[] => {
  const total = list.reduce((sum, c) => sum + c.probability, 0);
  return list.map((c) => ({ token: c.token, probability: c.probability / total }));
};

export function distribution(candidates: readonly Candidate[], { temperature, topK, topP }: Options): Chance[] {
  need(Number.isFinite(temperature) && temperature >= 0, `temperature 要是 0 以上的數字，收到 ${temperature}`);
  need(topK === undefined || (Number.isInteger(topK) && topK >= 1), `topK 要是 1 以上的整數，收到 ${topK}`);
  need(topP === undefined || (topP > 0 && topP <= 1), `topP 要大於 0、小於等於 1，收到 ${topP}`);
  need(new Set(candidates.map((c) => c.token)).size === candidates.length, "token 不可以重複");

  const sorted = candidates
    .filter((c) => Number.isFinite(c.weight) && c.weight > 0)
    .sort((a, b) => b.weight - a.weight || (a.token < b.token ? -1 : 1)); // filter 已經產生新陣列，排序不會動到輸入
  const first = sorted[0];
  if (!first) throw new Error("沒有可用的候選詞");
  if (temperature === 0) return [{ token: first.token, probability: 1 }];

  let list = normalize(sorted.map((c) => ({
    token: c.token,
    probability: c.weight === first.weight ? 1 : (c.weight / first.weight) ** (1 / temperature),
  })));
  if (topK !== undefined) list = normalize(list.slice(0, topK));
  if (topP !== undefined) {
    let sum = 0;
    const end = list.findIndex((c) => (sum += c.probability) >= topP - 1e-9);
    list = normalize(list.slice(0, end + 1));
  }
  return list;
}

export function pick(chances: readonly Chance[], roll: number): string {
  need(roll >= 0 && roll < 1, `roll 要在 0 以上、小於 1，收到 ${roll}`);
  const last = chances.at(-1);
  if (!last) throw new Error("沒有可以選的 token");
  let sum = 0;
  for (const c of chances) if (roll < (sum += c.probability)) return c.token;
  return last.token;
}
