// 模型每次只選下一個詞。這裡用固定的票數與骰子值，重現「怎麼選」的過程。
// 沒有真的模型。票數是我們編的示範值，真實的候選詞有好幾萬個。

export type Votes = Record<string, number>; // 候選詞 → 票數，越高代表越可能接在後面
export type Settings = { temperature: number; topK?: number; topP?: number };
export type Chance = { token: string; probability: number }; // 0 到 1，全部加起來是 1

/** 「包裹還沒收到。」「不好意思，我先幫您＿＿」後面可能接什麼。 */
export const VOTES: Votes = { 查詢: 50, 確認: 25, 聯絡: 12, 退款: 8, 補寄: 4, 唱歌: 1 };

/** 把票數換成比例，讓總和是 1。 */
const normalize = (items: Chance[]): Chance[] => {
  const total = items.reduce((sum, c) => sum + c.probability, 0);
  return items.map((c) => ({ ...c, probability: c.probability / total }));
};

/** 依序套用 temperature、top-k、top-p。前面砍掉的，後面看不到。 */
export function reshape(votes: Votes, { temperature, topK, topP }: Settings): Chance[] {
  const top = Math.max(...Object.values(votes));
  let list = normalize(
    Object.entries(votes)
      .map(([token, count]) => ({ token, probability: (count / top) ** (1 / temperature) })) // 低溫拉開差距，高溫縮小差距
      .sort((a, b) => b.probability - a.probability),
  );
  if (topK !== undefined) list = normalize(list.slice(0, topK)); // 只留前 K 名
  if (topP !== undefined) {
    let sum = 0;
    const end = list.findIndex((c) => (sum += c.probability) >= topP); // 累積到 P 就停，跨過門檻的那一個也留下
    list = normalize(end === -1 ? list : list.slice(0, end + 1));
  }
  return list;
}

/** 骰子落在哪一段，就選哪一個。roll 是 0 以上、小於 1 的數字。 */
export function pick(list: Chance[], roll: number): string {
  let sum = 0;
  for (const c of list) if (roll < (sum += c.probability)) return c.token;
  return list.at(-1)!.token;
}

/** 固定的十次骰子，每種設定都用同一組，差別就只來自設定。 */
export const ROLLS = [0.12, 0.55, 0.83, 0.97, 0.31, 0.72, 0.91, 0.05, 0.64, 0.99];
export const CASES: [string, Settings][] = [
  ["原本的票數（temperature 1）", { temperature: 1 }],
  ["低溫（temperature 0.5）", { temperature: 0.5 }],
  ["高溫（temperature 2）", { temperature: 2 }],
  ["高溫 + top-k 3", { temperature: 2, topK: 3 }],
  ["高溫 + top-p 0.8", { temperature: 2, topP: 0.8 }],
];

/** 永遠選分數最高的，也就是 temperature 0 想做的事。同分時選字典順序在前的。 */
export const greedy = (scores: Record<string, number>): string =>
  Object.entries(scores).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))[0]![0];

/** 同樣三個數字，相加的順序不同，浮點數的結果就不同，第一名也跟著換人。 */
export const addInOrder = () => {
  const [a, b, c] = [0.1, 0.2, 0.3] as const;
  return [
    { 退貨: a + b + c, 換貨: 0.6 }, // 先加前兩個
    { 退貨: a + (b + c), 換貨: 0.6 }, // 先加後兩個
  ].map((scores) => ({ scores, winner: greedy(scores) }));
};

if (import.meta.main) {
  const percent = (n: number) => `${(n * 100).toFixed(1)}%`;
  for (const [title, settings] of CASES) {
    const list = reshape(VOTES, settings);
    console.log(title);
    console.log(`  ${list.map((c) => `${c.token} ${percent(c.probability)}`).join("、")}`);
    console.log(`  擲十次：${ROLLS.map((roll) => pick(list, roll)).join(" ")}`);
  }
  console.log("永遠選第一名，只改相加的順序：");
  for (const { scores, winner } of addInOrder()) console.log(`  退貨 ${scores.退貨}、換貨 ${scores.換貨} → ${winner}`);
}
