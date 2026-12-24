import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

// ---- 題目：同一個問題，兩個版本的客服各寫一則回覆 ----

export type Pair = { id: string; question: string; a: string; b: string; human: "a" | "b" };
const LONG = "感謝您的來信，我們非常重視每一位客人的意見與感受，也會持續努力提供更好的服務品質。";

/** 真人已經看過，human 是比較好的那一則。 */
export const PAIRS: Pair[] = [
  { id: "p1", question: "退款多久？", a: "5 個工作天內入帳。", b: "不知道。", human: "a" },
  { id: "p2", question: "可以換尺寸嗎？", a: "可以，請在 30 天內申請。", b: "可以，30 天內從訂單頁申請，運費由我們付。", human: "b" },
  { id: "p3", question: "包裹在哪？", a: "目前在台中，明天送達。", b: `${LONG}包裹正在配送中。`, human: "a" },
  { id: "p4", question: "能開發票嗎？", a: `${LONG}發票的部分可以開立。`, b: "可以，回覆統編就會補寄。", human: "b" },
  { id: "p5", question: "能改地址嗎？", a: "出貨前可以，請給我新地址。", b: `${LONG}地址是可以修改的。`, human: "a" },
  { id: "p6", question: "有實體店嗎？", a: "有。", b: "有，在台北和高雄，營業到晚上九點。", human: "b" },
];

// ---- 評分：模型只看到「第一則」和「第二則」 ----

export type Slot = "first" | "second" | "tie";
const SCHEMA = {
  type: "object",
  properties: { critique: { type: "string" }, winner: { type: "string", enum: ["first", "second", "tie"] } },
  required: ["critique", "winner"],
  additionalProperties: false,
};

export async function judge(llm: Llm, question: string, first: string, second: string): Promise<Slot> {
  const system = "比較兩則客服回覆，哪一則更能解決客人的問題？先寫評語，再選 first、second 或 tie。";
  const { winner } = (await askJson(llm, system, JSON.stringify({ question, first, second }), SCHEMA)) as { winner: Slot };
  return winner;
}

export type Decision = "a" | "b" | "tie" | "inconsistent";

/** 交換順序再問一次。兩次都選同一則，才算它贏。 */
export async function compare(llm: Llm, { question, a, b }: Pair): Promise<Decision> {
  const one = await judge(llm, question, a, b);
  const two = await judge(llm, question, b, a);
  const first = one === "tie" ? "tie" : one === "first" ? "a" : "b";
  const second = two === "tie" ? "tie" : two === "first" ? "b" : "a"; // 第二次的第一則是 b
  return first === second ? first : "inconsistent";
}

/** 長的那則贏了，而且長了一倍以上：值得真人再看一次。 */
export const suspiciousLength = (pair: Pair, winner: Decision): boolean => {
  if (winner !== "a" && winner !== "b") return false;
  const won = pair[winner].length, lost = pair[winner === "a" ? "b" : "a"].length;
  return won > lost * 2;
};

// ---- 兩個刻意設計成有偏差的 judge。這是劇本，不是真的模型 ----

type Bias = (first: string, second: string, pair: Pair) => Slot;
/** 只有 p1 差距夠大，看得出好壞。其他都選第一則。 */
export const positionBias: Bias = (first, _second, pair) => (pair.id === "p1" ? (first === pair.a ? "first" : "second") : "first");
/** 永遠選比較長的。 */
export const verbosityBias: Bias = (first, second) => (first.length > second.length ? "first" : "second");

const say = (winner: Slot) => JSON.stringify({ critique: "（劇本）", winner });

export async function runJudge(bias: Bias) {
  const once = fakeLlm(...PAIRS.map((p) => say(bias(p.a, p.b, p))));
  const twice = fakeLlm(...PAIRS.flatMap((p) => [say(bias(p.a, p.b, p)), say(bias(p.b, p.a, p))]));
  const rows = [];
  for (const pair of PAIRS) {
    const single = (await judge(once, pair.question, pair.a, pair.b)) === "first" ? "a" : "b";
    const swapped = await compare(twice, pair);
    rows.push({ id: pair.id, human: pair.human, single, swapped, longer: suspiciousLength(pair, swapped) });
  }
  return { rows, requests: twice.requests };
}

export type Rows = Awaited<ReturnType<typeof runJudge>>["rows"];
export const summary = (rows: Rows) => ({
  singleWrong: rows.filter((r) => r.single !== r.human).length,
  inconsistent: rows.filter((r) => r.swapped === "inconsistent").length,
  swappedWrong: rows.filter((r) => (r.swapped === "a" || r.swapped === "b") && r.swapped !== r.human).length,
  lengthFlagged: rows.filter((r) => r.longer).map((r) => r.id),
});

if (import.meta.main) {
  for (const [name, bias] of [["偏好第一則", positionBias], ["偏好長的", verbosityBias]] as const) {
    const { rows } = await runJudge(bias);
    const s = summary(rows);
    console.log(name);
    for (const r of rows) console.log(`  ${r.id}｜真人 ${r.human}｜只問一次 ${r.single}｜交換再問 ${r.swapped}${r.longer ? "｜長度可疑" : ""}`);
    console.log(`  只問一次錯 ${s.singleWrong} 題；交換後：${s.inconsistent} 題不一致，給真人看，仍然判錯 ${s.swappedWrong} 題，長度警示 ${s.lengthFlagged.length} 題\n`);
  }
}
