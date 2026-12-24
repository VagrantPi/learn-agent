import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";
import { showEntry, TranscriptLog } from "../05-memory-layers-and-transcripts/main.ts";

const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const string = { type: "string" };

// ---- 一、筆記：新的取代舊的，但舊的不刪 ----

export type Note = { id: string; topic: string; text: string; source: string; supersededBy?: string };

/** 一個主題只能有一條目前有效的筆記。已經有了，就把舊的標成被取代。 */
export function record(notes: Note[], input: { topic: string; text: string; source: string }): Note {
  const note: Note = { id: `n${notes.length + 1}`, ...input };
  const old = notes.find((n) => n.topic === input.topic && !n.supersededBy);
  if (old) old.supersededBy = note.id;
  notes.push(note);
  return note;
}
export const current = (notes: Note[]) => notes.filter((n) => !n.supersededBy);

export const EXTRACT = "從這段對話挑出以後會用到的規則。topic 沿用已有的主題名稱，沒有合適的才新增。source 填依據的編號。";
const NOTES_SCHEMA = object({ notes: { type: "array", items: object({ topic: string, text: string, source: string }) } });

export async function extract(llm: Llm, log: TranscriptLog, session: string, notes: Note[]) {
  const topics = current(notes).map((n) => `- ${n.topic}：${n.text}`).join("\n") || "（還沒有）";
  const input = `<existing>\n${topics}\n</existing>\n<transcript>\n${log.list(session).map(showEntry).join("\n")}\n</transcript>`;
  const found = ((await askJson(llm, EXTRACT, input, NOTES_SCHEMA)) as { notes: { topic: string; text: string; source: string }[] }).notes;
  for (const n of found) if (!log.get(n.source)) throw new Error(`沒有 ${n.source} 這筆紀錄`); // 全部檢查完才寫入
  return found.map((n) => record(notes, n));
}

// ---- 二、wiki：把相關的筆記整理成互相連結的頁面 ----

export type Wiki = Record<string, string>; // 頁名 → 內容，[[頁名]] 是連結
const WIKI_SCHEMA = object({ pages: { type: "array", items: object({ name: string, body: string }) } });
export const BUILD = "把筆記整理成 wiki。一頁一個主題，相關的頁面用 [[頁名]] 互相連結，每個主張後面附上來源編號。index 頁列出所有頁面。只輸出要新增或改寫的頁面。";

const linksOf = (body: string) => [...body.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]!);
const sourcesOf = (body: string) => [...body.matchAll(/s\d+#\d+/g)].map((m) => m[0]);

/** 程式檢查得出來的問題：斷掉的連結、不存在的來源、從 index 走不到的頁面。內容對不對，它看不出來。 */
export function lint(wiki: Wiki, log: TranscriptLog): string[] {
  const problems = Object.entries(wiki).flatMap(([name, body]) => [
    ...linksOf(body).filter((l) => !Object.hasOwn(wiki, l)).map((l) => `${name} 連到不存在的頁面 ${l}`),
    ...sourcesOf(body).filter((s) => !log.get(s)).map((s) => `${name} 引用不存在的來源 ${s}`),
  ]);
  const seen = new Set(["index"]);
  for (const name of seen) for (const l of linksOf(wiki[name] ?? "")) seen.add(l); // 走訪時加入的項目，也會被走訪到
  return [...problems, ...Object.keys(wiki).filter((n) => !seen.has(n)).map((n) => `從 index 走不到 ${n}`)];
}

/** 一輪整理：讀目前的 wiki、筆記和上一輪的問題，寫出要改的頁面。 */
export async function buildPass(llm: Llm, wiki: Wiki, notes: Note[], log: TranscriptLog): Promise<Wiki> {
  const input = `<wiki>\n${JSON.stringify(wiki, null, 2)}\n</wiki>\n<notes>\n${current(notes).map((n) => `- ${n.topic}：${n.text}（${n.source}）`).join("\n")}\n</notes>\n<problems>\n${lint(wiki, log).join("\n")}\n</problems>`;
  const { pages } = (await askJson(llm, BUILD, input, WIKI_SCHEMA)) as { pages: { name: string; body: string }[] };
  return { ...wiki, ...Object.fromEntries(pages.map((p) => [p.name, p.body])) };
}

// ---- 三、查詢：先看索引，再沿連結讀需要的頁面 ----

export const pageRead = (wiki: Wiki): AgentTool => ({
  spec: { name: "page_read", description: "讀取 wiki 的一頁。[[頁名]] 是連結，可以接著讀那一頁。", input_schema: { type: "object", properties: { name: string }, required: ["name"] } },
  run: (input) => {
    const name = stringField(input, "name");
    if (!Object.hasOwn(wiki, name)) throw new Error(`沒有「${name}」這一頁。可用的頁面：${Object.keys(wiki).join("、")}`);
    return wiki[name]!;
  },
});
export const answerSystem = (wiki: Wiki) => `你是報表助理。先看索引，再讀需要的頁面。\n\n<index>\n${wiki.index}\n</index>`;

/** 關鍵字搜尋：字要一樣才找得到。 */
export const keywordSearch = (notes: Note[], word: string) => current(notes).filter((n) => `${n.topic} ${n.text}`.includes(word));

// ---- 示範 ----

export function transcripts(): TranscriptLog {
  const log = new TranscriptLog();
  log.append("s1", "user", "資料庫的金額單位是分，不是元。");
  log.append("s1", "user", "營收要扣掉退款。退款看 orders 的 status = refunded。");
  log.append("s1", "user", "財務部每月 5 日關帳，之後數字不再變動。");
  log.append("s2", "user", "這週開始，退款改記在 refunds 表，orders.status 不再更新。");
  return log;
}

const RULES_1 = [
  { topic: "金額單位", text: "資料庫的金額單位是分", source: "s1#1" },
  { topic: "退款資料", text: "退款看 orders.status = refunded", source: "s1#2" },
  { topic: "營收定義", text: "營收 = 訂單總額 - 退款", source: "s1#2" },
  { topic: "關帳日", text: "每月 5 日關帳，之後數字不變", source: "s1#3" },
];
const RULES_2 = [{ topic: "退款資料", text: "退款看 refunds 表，orders.status 已停止更新", source: "s2#1" }];
const FIRST_PASS = [
  { name: "index", body: "- [[營收]]：定義與算法\n- [[關帳]]：數字什麼時候確定" },
  { name: "營收", body: "營收 = 訂單總額 - 退款（s1#2）。單位是分，要除以 100（s1#1）。退款的查法見 [[退款]]。" },
  { name: "關帳", body: "每月 5 日關帳（s1#3）。在那之前，[[營收]] 還會變動。" },
];
const SECOND_PASS = [
  { name: "index", body: "- [[營收]]：定義與算法\n- [[退款資料]]：去哪裡查\n- [[關帳]]：數字什麼時候確定" },
  { name: "營收", body: "營收 = 訂單總額 - 退款（s1#2）。單位是分，要除以 100（s1#1）。退款的查法見 [[退款資料]]。" },
  { name: "退款資料", body: "查 refunds 表（s2#1）。舊做法是看 orders.status，已停止更新（s1#2）。用在 [[營收]]。" },
];
export const QUESTION = "12 月的銷售額怎麼算？現在的數字可以寄出去嗎？";

export async function demo() {
  const log = transcripts();
  const notes: Note[] = [];
  const extractor = fakeLlm(JSON.stringify({ notes: RULES_1 }), JSON.stringify({ notes: RULES_2 }));
  await extract(extractor, log, "s1", notes);
  await extract(extractor, log, "s2", notes);

  const builder = fakeLlm(JSON.stringify({ pages: FIRST_PASS }), JSON.stringify({ pages: SECOND_PASS }));
  const first = await buildPass(builder, {}, notes, log);
  const wiki = await buildPass(builder, first, notes, log);

  const read = (name: string) => ({ tool: "page_read", input: { name } });
  const reader = fakeLlm(read("營收"), read("退款資料"), read("關帳"), "訂單總額減去 refunds 表的退款，再除以 100（s1#1、s1#2、s2#1）。1/5 關帳前數字還會變，建議之後再寄（s1#3）。");
  const answer = await runAgent(reader, { system: answerSystem(wiki), tools: [pageRead(wiki)], approve: async () => true }, QUESTION);
  return { log, notes, first, wiki, answer: answer.text, extractor, builder, reader };
}

if (import.meta.main) {
  const { log, notes, first, wiki, answer, extractor, reader } = await demo();
  console.log("== 筆記\n", notes, `\n\n整理 s2 時送出的內容：\n${extractor.requests[1]!.messages[0]!.content}`);
  console.log("\n== 第一輪 wiki 的問題\n", lint(first, log), "\n== 第二輪\n", lint(wiki, log), "\n", wiki);
  console.log(`\n== 問：${QUESTION}\n${answer}\n${reader.requests.length} 次請求，合計約 ${reader.requests.reduce((sum, r) => sum + approxTokens(JSON.stringify(r)), 0)} tokens（估算）`);
  console.log("\n== 關鍵字搜尋「銷售額」：", keywordSearch(notes, "銷售額"), "\n「營收」：", keywordSearch(notes, "營收").map((n) => n.id));
}
