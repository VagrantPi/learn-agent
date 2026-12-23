import type Anthropic from "@anthropic-ai/sdk";

/**
 * 近似 token 數：中日韓文字與全形符號每個算 1，其他每 4 個字元算 1。
 * 只能用來比較兩個版本誰比較長。要準確數字，請用真的 API 回傳的 usage。
 */
export function approxTokens(text: string): number {
  const wide = text.match(/[　-鿿＀-￯]/g)?.length ?? 0;
  return wide + Math.ceil((text.length - wide) / 4);
}

/** 工具規格每次請求都會送給模型，所以工具越多，每一步的固定成本越高。 */
export const schemaTokens = (specs: Anthropic.Tool[]): number => approxTokens(JSON.stringify(specs));
