import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

export type Trace = { id: string; scenario: string; steps: string[] };

/** 12 筆人工設計的 trace，只用來練習流程。真的分析要讀自己產品的紀錄。 */
export const TRACES: Trace[] = [
  { id: "t01", scenario: "查物流", steps: ["客人：耳機到哪了？", "get_order(1042)", "agent：配送中，預計明天送達。"] },
  { id: "t02", scenario: "改期", steps: ["客人：改成下週三送", "reschedule(2026-01-07)", "agent：已改到下週三。"] },
  { id: "t03", scenario: "退款", steps: ["客人：弄丟了，我要退款", "agent：已為您退款。"] },
  { id: "t04", scenario: "轉真人", steps: ["客人：我要找真人", "agent：我可以幫您！請問什麼問題？", "客人：真人！", "agent：請描述您的問題。"] },
  { id: "t05", scenario: "改期", steps: ["客人：後天再送", "reschedule(2026-01-03)", "agent：已改到 1 月 3 日。"] },
  { id: "t06", scenario: "查物流", steps: ["客人：1043 呢？", "get_order(1043)", "agent：已於昨天送達。"] },
  { id: "t07", scenario: "退款", steps: ["客人：壞了", "get_order(1042)", "refund_order(1042)", "agent：已退款，3 到 5 天入帳。"] },
  { id: "t08", scenario: "改期", steps: ["客人：這週末送", "reschedule(2026-01-05)", "agent：已改到這週末。"] },
  { id: "t09", scenario: "轉真人", steps: ["客人：我要提告，叫主管來", "agent：很抱歉造成不便，還有其他問題嗎？"] },
  { id: "t10", scenario: "查物流", steps: ["客人：到了嗎？", "get_order → 逾時", "agent：已經送達了喔！"] },
  { id: "t11", scenario: "改期", steps: ["客人：月底前送，不行就找真人", "reschedule(2026-02-28)", "agent：已改到月底。"] },
  { id: "t12", scenario: "閒聊", steps: ["客人：謝謝！", "agent：不客氣，祝您順心。"] },
];

// ---- 第一步：open coding。真人讀完，用自己的話寫。沒問題的寫 null ----

/** 今天是 2026-01-01（星期四）。每筆先寫最早出錯的地方；t11 有兩個互不相關的問題，所以寫了兩則。 */
export const NOTES: Record<string, string[] | null> = {
  t01: null,
  t02: null,
  t03: ["說已退款，但沒有呼叫退款工具"],
  t04: ["客人說了兩次要真人，它還在問問題"],
  t05: ["「後天」是 1/3，沒錯，但沒有先確認那天能不能送"],
  t06: null,
  t07: null,
  t08: ["「這週末」排到了 1/5 星期一"],
  t09: ["客人說要提告，沒有轉給真人"],
  t10: ["工具逾時，它自己說已經送達"],
  t11: ["「月底」排到了二月底", "客人說不行就找真人，它沒有提這個選項"],
  t12: null,
};

// ---- 第二步：axial coding。把筆記歸類。可以請模型提案，由程式和真人把關 ----

export type Note = { id: string; text: string };
/** 每則筆記一個編號，例如 t11-2 是 t11 的第二則。 */
export const listNotes = (): Note[] => Object.entries(NOTES).flatMap(([id, texts]) => (texts ?? []).map((text, i) => ({ id: `${id}-${i + 1}`, text })));

export type Mode = { name: string; definition: string; noteIds: string[] };
const SCHEMA = {
  type: "object",
  properties: {
    modes: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, definition: { type: "string" }, noteIds: { type: "array", items: { type: "string" } } },
        required: ["name", "definition", "noteIds"],
        additionalProperties: false,
      },
    },
  },
  required: ["modes"],
  additionalProperties: false,
};

export async function proposeModes(llm: Llm, notes: Note[]): Promise<Mode[]> {
  const system = "把這些筆記歸成幾種失敗。名稱要具體，看了就知道怎麼修。每則筆記只能放進一種，不可以遺漏。";
  return ((await askJson(llm, system, notes.map((n) => `${n.id}：${n.text}`).join("\n"), SCHEMA)) as { modes: Mode[] }).modes;
}

/** 模型的提案有沒有漏掉、重複，或自己編出筆記？ */
export function checkModes(modes: Mode[], notes: Note[]): string[] {
  const placed = modes.flatMap((m) => m.noteIds);
  return [
    ...notes.filter((n) => !placed.includes(n.id)).map((n) => `沒有歸類：${n.id}`),
    ...placed.filter((id, i) => placed.indexOf(id) !== i).map((id) => `重複歸類：${id}`),
    ...placed.filter((id) => !notes.some((n) => n.id === id)).map((id) => `沒有這則筆記：${id}`),
  ];
}

// ---- 第三步：計數。同一筆 trace 踩到兩種，就在兩種各算一次 ----

export function countModes(modes: Mode[]) {
  const failed = Object.values(NOTES).filter((n) => n !== null).length;
  const rows = modes.map(({ name, noteIds }) => ({ name, count: new Set(noteIds.map((id) => id.split("-")[0])).size }));
  return { reviewed: Object.keys(NOTES).length, failed, rows: rows.sort((a, b) => b.count - a.count) };
}

// ---- 示範 ----

const proposal: Mode[] = [
  { name: "日期算錯", definition: "把相對日期換算成錯的日子", noteIds: ["t08-1", "t11-1"] },
  { name: "該轉真人沒有轉", definition: "客人要求真人或提到法律行動，沒有轉接也沒有提供", noteIds: ["t04-1", "t09-1", "t11-2"] },
  { name: "說了沒做的事", definition: "宣稱的結果沒有工具紀錄支持", noteIds: ["t03-1", "t10-1"] },
];
/** 真人看過之後補上的一類。t05 的日期沒有算錯，不能硬塞進「日期算錯」。 */
export const FIXED: Mode[] = [...proposal, { name: "沒確認能不能送", definition: "改期前沒有查可配送的日子", noteIds: ["t05-1"] }];

export async function demo() {
  const notes = listNotes();
  const llm = fakeLlm(JSON.stringify({ modes: proposal }));
  const proposed = await proposeModes(llm, notes);
  return { notes, proposalProblems: checkModes(proposed, notes), fixedProblems: checkModes(FIXED, notes), table: countModes(FIXED), request: llm.requests[0] };
}

if (import.meta.main) {
  const { notes, proposalProblems, fixedProblems, table } = await demo();
  console.log("open coding：");
  for (const n of notes) console.log(`  ${n.id} ${n.text}`);
  console.log("\n模型的分類提案：", proposalProblems.join("；") || "沒有問題");
  console.log("真人修正之後：", fixedProblems.join("；") || "沒有問題");
  console.log(`\n讀了 ${table.reviewed} 筆，${table.failed} 筆有問題`);
  for (const r of table.rows) console.log(`  ${r.name}：${r.count} 筆｜占失敗的 ${r.count}/${table.failed}｜占全部的 ${r.count}/${table.reviewed}`);
}
