import type Anthropic from "@anthropic-ai/sdk";
import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { fakeLlm } from "../../shared/fake.ts";
import { approxTokens, schemaTokens } from "../../shared/tokens.ts";
import { stringField } from "../../shared/tools.ts";

export type Topic = "refund" | "shipping" | "product";
/** topics 空白代表每次都要帶上。 */
export type Rule = { topics: Topic[]; text: string };
export type Doc = { id: string; title: string; body: string };

// ---- 改良前：把每種情況都寫成 if-else，再附上所有文件 ----

export const BRITTLE_RULES = [
  "如果客人說「沒收到」，而且訂單在 3 天內，回覆「請再等等」。",
  "如果客人說「沒收到」，而且訂單超過 3 天但未滿 7 天，回覆「我們正在查詢」。",
  "如果客人說「沒收到」，而且訂單超過 7 天，回覆「很抱歉，已轉交專人」。",
  "如果客人說「壞了」，而且商品是耳機，先問左耳還是右耳。",
  "如果客人說「壞了」，而且商品是充電器，先問指示燈是什麼顏色。",
  "如果客人說「壞了」，而且商品不是耳機也不是充電器，請他拍照。",
  "如果客人說「退貨」，而且是第一次購買，先問原因，再回覆退貨連結。",
  "如果客人說「退貨」，而且不是第一次購買，直接回覆退貨連結。",
  "如果客人用了驚嘆號，先道歉再回答。",
  "如果客人在晚上 10 點後來信，開頭加上「這麼晚還打擾您」。",
];

// ---- 改良後：說明目標、判斷依據與界線，細節交給模型 ----

export const RULES: Rule[] = [
  { topics: [], text: "你是電商客服。目標是讓客人知道現在的狀況，以及接下來會發生什麼。" },
  { topics: [], text: "只說查得到的事實。文件沒寫、或超出你的權限，就說明會轉交專人，不要猜。" },
  { topics: ["refund"], text: "談退款前，先確認訂單日期與商品狀態。符合條件就直接說明步驟，不要要求客人提供你查得到的資料。" },
  { topics: ["shipping"], text: "包裹延遲時，先給目前位置與預計日期，再說超過那天會怎麼處理。" },
  { topics: ["product"], text: "排除故障從最容易的步驟開始，一次只請客人做一件事。" },
];

const clauses = (subject: string) =>
  ["適用範圍", "計算方式", "例外情況", "申請步驟", "處理時間", "所需資料", "聯絡窗口", "修訂紀錄"]
    .map((part, i) => `${i + 1}. ${subject}的${part}：以訂單成立時公告的內容為準，客服可依實際狀況說明，並在工單留下紀錄，方便後續查詢與稽核。`)
    .join("\n");

const doc = (id: string, title: string, fact: string): Doc => ({ id, title, body: `${title}\n${fact}\n${clauses(title)}` });
export const DOCS: Doc[] = [
  doc("policy/refund", "退款條件", "到貨 7 天內可以退款，商品要保持完整。"),
  doc("policy/refund-opened", "已拆封商品的退款", "耳機拆封後，只有故障才能退款，並由本店負擔運費。"),
  doc("policy/shipping", "配送時間", "本島 2 個工作天，離島 5 個工作天。"),
  doc("policy/lost-parcel", "包裹遺失", "物流確認遺失後，可以選擇全額退款或重新出貨。"),
  doc("policy/warranty", "保固", "耳機保固一年，人為損壞不在範圍內。"),
  doc("guide/earbuds-pairing", "耳機配對", "同時按住兩耳 5 秒，直到指示燈閃白光。"),
  doc("guide/earbuds-reset", "耳機重置", "放回充電盒，按住盒底按鈕 10 秒。"),
  doc("guide/charger", "充電器故障排除", "先換一條線，再換一個插座。"),
];

/** 文件的索引：只有識別符和標題。模型靠它決定要讀哪一份。 */
export const indexLine = (d: Doc): string => `- ${d.id}：${d.title}（約 ${approxTokens(d.body)} tokens）`;

export function rulesFor(rules: Rule[], topics: Topic[]): string[] {
  return rules.filter((r) => r.topics.length === 0 || r.topics.some((t) => topics.includes(t))).map((r) => r.text);
}

const section = (name: string, lines: string[]) => `<${name}>\n${lines.join("\n")}\n</${name}>`;

/** 改良前：啟動時就把所有可能用到的東西放進去。 */
export const eagerSystem = (): string =>
  [section("instructions", BRITTLE_RULES), section("documents", DOCS.map((d) => d.body))].join("\n\n");

/** 改良後：這次用得到的規則，加上文件索引。 */
export const leanSystem = (topics: Topic[]): string =>
  [section("instructions", rulesFor(RULES, topics)), section("document_index", DOCS.map(indexLine))].join("\n\n");

/** Just-in-time：內容留在外面，模型需要時才用識別符載入。 */
export function kbRead(docs: Doc[]): AgentTool {
  return {
    spec: {
      name: "kb_read",
      description: "讀取一份客服文件的全文。先從 document_index 挑標題最相關的一份，答案不夠再讀下一份。",
      input_schema: {
        type: "object",
        properties: { doc_id: { type: "string", description: "document_index 裡的識別符，例如 policy/refund" } },
        required: ["doc_id"],
      },
    },
    run: (input) => {
      const id = stringField(input, "doc_id");
      const found = docs.find((d) => d.id === id);
      if (!found) throw new Error(`沒有文件 ${id}。可用的識別符：${docs.map((d) => d.id).join("、")}`);
      return found.body;
    },
  };
}

/** 一次請求送出的所有內容：system、工具規格與訊息。 */
export const requestTokens = (r: { system?: unknown; tools?: unknown; messages: Anthropic.MessageParam[] }): number =>
  approxTokens(String(r.system ?? "")) + (r.tools ? schemaTokens(r.tools as Anthropic.Tool[]) : 0) + approxTokens(JSON.stringify(r.messages));

if (import.meta.main) {
  const question = "耳機拆封後才發現左耳沒聲音，可以退款嗎？";
  const answer = "可以。拆封後的耳機若是故障就能退款，運費由我們負擔。";
  const approve = async () => false;

  const eager = fakeLlm(answer);
  await runAgent(eager, { system: eagerSystem(), tools: [], approve }, question);
  const lean = fakeLlm({ tool: "kb_read", input: { doc_id: "policy/refund-opened" } }, answer);
  await runAgent(lean, { system: leanSystem(["refund"]), tools: [kbRead(DOCS)], approve }, question);

  const parts = { "寫死的規則": BRITTLE_RULES.join("\n"), "分層後的規則": rulesFor(RULES, ["refund"]).join("\n"), "全部文件": DOCS.map((d) => d.body).join("\n"), "文件索引": DOCS.map(indexLine).join("\n"), "一份文件": DOCS[1]!.body };
  for (const [name, text] of Object.entries(parts)) console.log(`${name}：約 ${approxTokens(text)} tokens`);
  console.log("\n全部塞入，每次請求：", eager.requests.map(requestTokens));
  console.log("按需載入，每次請求：", lean.requests.map(requestTokens));
}
