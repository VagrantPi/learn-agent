import { answer } from "../02-augmented-llm/main.ts";
import { ask, askJson, claude, type Llm } from "../../shared/llm.ts";

const CATEGORIES = ["refund", "technical", "general", "unclear"] as const;
export type Category = (typeof CATEGORIES)[number];

const CLASSIFY = `判斷客服訊息的類別，不要回答問題。
- refund：退款、退貨、訂單沒到
- technical：網站或 App 無法使用
- general：運費、營業時間等一般詢問
- unclear：同時屬於多類，或看不出要什麼`;

export async function classify(llm: Llm, message: string): Promise<Category> {
  const result = await askJson(llm, CLASSIFY, message, {
    type: "object",
    properties: { category: { type: "string", enum: CATEGORIES } },
    required: ["category"],
    additionalProperties: false,
  });
  const category = (result as { category?: unknown }).category;
  return CATEGORIES.find((c) => c === category) ?? "unclear";
}

// 每一類有自己的流程，互不影響
const ROUTES: Record<Category, (llm: Llm, message: string) => Promise<string>> = {
  refund: (llm, message) => answer(llm, [], message), // 第 2 課：可查政策與訂單
  technical: (llm, message) => ask(llm, "你是技術客服。一次只給一個排除步驟，並請客人回報結果。", message),
  general: (llm, message) => ask(llm, "你是客服。用兩句話以內回答，不確定就說會再確認。", message),
  unclear: async () => "已為您轉接專人，請稍候。", // 不再呼叫模型
};

export async function route(llm: Llm, message: string) {
  const category = await classify(llm, message);
  return { category, reply: await ROUTES[category](llm, message) };
}

if (import.meta.main) {
  for (const message of ["訂單 1042 還沒到，我要退款", "App 一打開就閃退", "你們幾點下班？", "那個怎麼辦"]) {
    console.log(message, "→", await route(claude, message));
  }
}
