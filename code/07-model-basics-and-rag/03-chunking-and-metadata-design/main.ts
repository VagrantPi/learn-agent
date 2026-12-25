// 同一份退貨規定，用不同方式切段，再看同樣的問題找到哪一段。
// 沒有真的 embedding：分數只是「問題的關鍵詞有幾個出現在段落裡」。

export const POLICY = `# 退貨規定
## 一般商品
收到商品後 7 天內可以退貨。商品要保持全新，吊牌和包裝都要留著。

退款會在收到退貨後 5 個工作天內，退回原本的付款方式。

## 生鮮食品
不適用 7 天退貨。收到時若已損壞，請在 24 小時內拍照回報。

## 退貨運費
| 會員等級 | 運費 |
| 一般 | 80 元 |
| 金卡 | 免費 |`;

/** 做法一：每 size 個字切一段，後一段重複前一段的最後 overlap 個字。 */
export function fixedChunks(text: string, size: number, overlap: number): string[] {
  const chunks: string[] = [];
  for (let start = 0; ; start += size - overlap) {
    chunks.push(text.slice(start, start + size));
    if (start + size >= text.length) return chunks; // 已經到結尾，再切只會得到重複的內容
  }
}

/** 做法二：在標題的地方切。標題放進 section，不留在內文。 */
export function sectionChunks(text: string): { section: string; text: string }[] {
  const [title, ...sections] = text.split("\n## ");
  return sections.map((part) => {
    const [heading, ...body] = part.split("\n");
    return { section: `${title!.replace("# ", "")} > ${heading}`, text: body.join("\n").trim() };
  });
}

/** 做法三：把章節寫回每一段的開頭，再拿去建立索引。 */
export const withContext = (chunk: { section: string; text: string }): string => `[${chunk.section}]\n${chunk.text}`;

/** 找出含有最多關鍵詞的段落。同分時選比較前面的。 */
export function search(chunks: string[], terms: string[]): { text: string; score: number } {
  return chunks
    .map((text) => ({ text, score: terms.filter((t) => text.includes(t)).length }))
    .sort((a, b) => b.score - a.score)[0]!;
}

/** needs 是回答時一定要一起看到的字，少一個就可能答錯。 */
export const QUESTIONS = [
  { ask: "生鮮食品可以退貨嗎？", terms: ["生鮮食品", "退貨"], needs: ["生鮮食品", "不適用"] },
  { ask: "金卡會員的退貨運費多少？", terms: ["金卡", "退貨運費"], needs: ["退貨運費", "金卡", "免費"] },
];

export const METHODS: Record<string, string[]> = {
  "固定 45 字": fixedChunks(POLICY, 45, 0),
  "固定 45 字，重疊 10 字": fixedChunks(POLICY, 45, 10),
  "固定 60 字": fixedChunks(POLICY, 60, 0), // 剛好都沒切壞，換一份文件就不一定
  依結構: sectionChunks(POLICY).map((c) => c.text),
  "依結構，加上章節": sectionChunks(POLICY).map(withContext),
};

if (import.meta.main) {
  for (const [name, chunks] of Object.entries(METHODS)) {
    console.log(`【${name}】${chunks.length} 段，共 ${chunks.join("").length} 字`);
    for (const { ask, terms, needs } of QUESTIONS) {
      const found = search(chunks, terms);
      const missing = needs.filter((n) => !found.text.includes(n));
      console.log(`  ${ask} 命中 ${found.score}/${terms.length} 個關鍵詞，${missing.length ? `少了：${missing.join("、")}` : "資訊完整"}`);
      console.log(`    ${JSON.stringify(found.text)}`);
    }
  }
}
