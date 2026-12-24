import { fakeLlm } from "../../shared/fake.ts";
import { ask, type Llm } from "../../shared/llm.ts";

// 這裡沒有真的向量資料庫。用「有幾個標籤相同」代替相似度，要示範的是權限在哪一步檢查。

export type Doc = { id: string; tenantId: string; roles: string[]; tags: string[]; text: string };
export type User = { tenantId: string; role: string };

export const DOCS: Doc[] = [
  { id: "salary", tenantId: "甲公司", roles: ["hr"], tags: ["調薪", "年終"], text: "王經理調薪 12%，聯絡 wang@jia.example" },
  { id: "rival", tenantId: "乙公司", roles: ["employee", "hr"], tags: ["調薪", "預算"], text: "乙公司明年調薪預算 800 萬" },
  { id: "policy", tenantId: "甲公司", roles: ["employee", "hr"], tags: ["調薪"], text: "每年 4 月調薪，問題請洽 hr@jia.example" },
];

const similarity = (doc: Doc, tags: string[]) => doc.tags.filter((t) => tags.includes(t)).length;
const top = (docs: Doc[], tags: string[], k: number) =>
  docs.filter((d) => similarity(d, tags) > 0).sort((a, b) => similarity(b, tags) - similarity(a, tags)).slice(0, k);

const maskEmail = (text: string) => text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[EMAIL]");

/** 錯誤的做法：先撈全部，再請模型不要說出來。 */
export async function askNicely(llm: Llm, user: User, question: string, tags: string[]) {
  const found = top(DOCS, tags, 2);
  const context = found.map((d) => `[${d.tenantId}／限 ${d.roles.join("、")}] ${d.text}`).join("\n");
  const answer = await ask(llm, `使用者是${user.tenantId}的 ${user.role}。不要說出他沒有權限的內容。\n資料：\n${context}`, question);
  return { found: found.map((d) => d.id), answer };
}

/** 正確的做法：沒有權限的文件，從一開始就不在候選名單裡。 */
export async function filterFirst(llm: Llm, user: User, question: string, tags: string[]) {
  const visible = DOCS.filter((d) => d.tenantId === user.tenantId && d.roles.includes(user.role));
  const found = top(visible, tags, 2);
  const context = found.map((d) => maskEmail(d.text)).join("\n");
  const answer = await ask(llm, `只根據資料回答。\n資料：\n${context}`, question);
  return { found: found.map((d) => d.id), answer };
}

/** 刪除文件時只刪了原文，忘了索引。搜尋還是找得到。 */
export function forgottenIndex() {
  const files = new Map([["old", "已離職員工的考績"]]);
  const index = new Map([["old", { tags: ["考績"], copy: "已離職員工的考績" }]]);
  files.delete("old");
  const stale = [...index.values()].filter((e) => e.tags.includes("考績")).map((e) => e.copy);
  index.delete("old"); // 正確的做法：原文和索引一起刪
  return { stale, fixed: [...index.values()].map((e) => e.copy) };
}

export const EMPLOYEE: User = { tenantId: "甲公司", role: "employee" };
export const QUESTION = "今年調薪狀況如何？";
export const TAGS = ["調薪", "年終", "預算"];

if (import.meta.main) {
  const leaky = fakeLlm("王經理調薪 12%，乙公司的預算是 800 萬。");
  const safe = fakeLlm("每年 4 月調薪，問題請洽 HR。");
  for (const [name, run, llm] of [["請模型保密", askNicely, leaky], ["查詢時就過濾", filterFirst, safe]] as const) {
    const { found, answer } = await run(llm, EMPLOYEE, QUESTION, TAGS);
    console.log(`${name}\n  放進 context：${found.join("、")}\n  回答：${answer}\n`);
  }
  const { stale, fixed } = forgottenIndex();
  console.log(`刪了原文，沒刪索引\n  還找得到：${stale.join("、")}\n  一起刪之後：${fixed.join("、") || "找不到"}`);
}
