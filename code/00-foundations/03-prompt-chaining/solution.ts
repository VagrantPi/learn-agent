import { ask, type Llm } from "../../shared/llm.ts";

const numbers = (text: string) => new Set(text.match(/\d+/g));

export function missingNumbers(zh: string, en: string): string[] {
  return [...numbers(zh).difference(numbers(en))];
}

export async function translate(llm: Llm, zh: string, maxAttempts = 2): Promise<string> {
  let input = zh;
  let missing: string[] = [];
  for (let i = 0; i < maxAttempts; i++) {
    const en = await ask(llm, "把公告翻成英文。所有數字保留阿拉伯數字，日期維持原格式。只輸出譯文。", input);
    missing = missingNumbers(zh, en);
    if (missing.length === 0) return en;
    input = `${zh}\n\n上一版譯文遺漏了這些數字，請補上：${missing.join("、")}`;
  }
  throw new Error(`譯文遺漏數字：${missing.join("、")}`);
}
