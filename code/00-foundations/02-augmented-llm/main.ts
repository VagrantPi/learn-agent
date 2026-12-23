import type Anthropic from "@anthropic-ai/sdk";
import { claude, textOf, type Llm } from "../../shared/llm.ts";
import { runTools, stringField, type Tool } from "../../shared/tools.ts";

const SYSTEM = "你是電商客服。只根據提供的政策與工具結果回答，查不到就說查不到。";

// 1. 檢索：由程式先找出相關資料
const POLICIES = [
  { keywords: ["退款", "退貨"], text: "到貨 7 天內可退貨；逾期未到貨可全額退款。" },
  { keywords: ["運費", "免運"], text: "滿 1000 元免運，未滿收 80 元。" },
];

// ponytail: 關鍵字比對，資料多到比對不準時再換成搜尋引擎或向量檢索
export function retrieve(question: string): string[] {
  return POLICIES.filter((p) => p.keywords.some((k) => question.includes(k))).map((p) => p.text);
}

// 2. 工具：由模型決定要不要用、參數填什麼
const ORDERS: Record<string, string> = { "1042": "運送中，已延遲 6 天" };

export const getOrder: Tool = {
  spec: {
    name: "get_order",
    description: "用訂單編號查詢訂單目前的狀態。客人提到特定訂單時使用。",
    input_schema: {
      type: "object",
      properties: { order_id: { type: "string", description: "訂單編號，例如 1042" } },
      required: ["order_id"],
    },
  },
  run: (input) => {
    const id = stringField(input, "order_id");
    if (!Object.hasOwn(ORDERS, id)) throw new Error(`查無訂單 ${id}`);
    return ORDERS[id]!;
  },
};

// 3. 記憶：history 由你保存，每次整份送出
export async function answer(llm: Llm, history: Anthropic.MessageParam[], question: string, tools = [getOrder]) {
  const policies = retrieve(question);
  const context = policies.length ? `<policy>\n${policies.join("\n")}\n</policy>\n\n` : "";
  history.push({ role: "user", content: context + question });

  const request = { system: SYSTEM, tools: tools.map((t) => t.spec), messages: history };
  let reply = await llm(request);
  history.push({ role: "assistant", content: reply.content });

  if (reply.stop_reason === "tool_use") {
    history.push(await runTools(reply, tools));
    reply = await llm({ ...request, tool_choice: { type: "none" } }); // 只給一輪工具，第二次必須回答
    history.push({ role: "assistant", content: reply.content });
  }
  return textOf(reply);
}

if (import.meta.main) {
  const history: Anthropic.MessageParam[] = [];
  for (const question of ["訂單 1042 還沒到，可以退款嗎？", "那要付運費嗎？"]) {
    console.log(`客人：${question}\n客服：${await answer(claude, history, question)}\n`);
  }
}
