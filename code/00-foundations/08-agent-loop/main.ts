import type Anthropic from "@anthropic-ai/sdk";
import { createInterface } from "node:readline/promises";
import { getOrder } from "../02-augmented-llm/main.ts";
import { claude, textOf, type Llm } from "../../shared/llm.ts";
import { runTools, stringField, type Tool } from "../../shared/tools.ts";

export type AgentTool = Tool & { needsApproval?: boolean };
export type Approve = (tool: string, input: unknown) => Promise<boolean>;

type Options = {
  system: string;
  tools: AgentTool[];
  approve: Approve;
  maxSteps?: number;
  onStep?: (step: number, content: Anthropic.ContentBlock[]) => void; // 讓人看得到 agent 在做什麼
};

/** 需要核准的工具，執行前先問真人。被拒絕也會告訴模型，讓它換個做法。 */
function withApproval(tool: AgentTool, approve: Approve): Tool {
  if (!tool.needsApproval) return tool;
  return {
    ...tool,
    run: async (input) => {
      if (!(await approve(tool.spec.name, input))) throw new Error("真人拒絕了這個動作，不要重試");
      return tool.run(input);
    },
  };
}

export async function runAgent(llm: Llm, options: Options, task: string) {
  const { system, approve, maxSteps = 10, onStep } = options;
  const tools = options.tools.map((t) => withApproval(t, approve));
  const history: Anthropic.MessageParam[] = [{ role: "user", content: task }];

  for (let step = 1; step <= maxSteps; step++) {
    const reply = await llm({ system, tools: tools.map((t) => t.spec), messages: history });
    history.push({ role: "assistant", content: reply.content });
    onStep?.(step, reply.content);

    if (reply.stop_reason !== "tool_use") return { status: "done" as const, text: textOf(reply), steps: step, history };
    history.push(await runTools(reply, tools)); // 環境回饋，下一輪模型就看得到
  }
  return { status: "step_limit" as const, text: "", steps: maxSteps, history }; // 交給真人接手
}

// ---- 客服情境的工具 ----

export const getShipment: AgentTool = {
  spec: {
    name: "get_shipment",
    description: "用訂單編號查詢包裹的物流紀錄。訂單顯示運送中，但客人反映沒收到時使用。",
    input_schema: {
      type: "object",
      properties: { order_id: { type: "string", description: "訂單編號，例如 1042" } },
      required: ["order_id"],
    },
  },
  run: (input) => {
    const id = stringField(input, "order_id");
    if (id !== "1042") throw new Error(`查無訂單 ${id} 的物流`);
    return "物流公司回報：包裹遺失";
  },
};

export function refundTool(refund: (orderId: string) => void): AgentTool {
  return {
    needsApproval: true, // 會動到錢，寫死在程式裡，不讓模型決定
    spec: {
      name: "refund_order",
      description: "對整筆訂單全額退款。執行前必須先查過訂單與物流，確認符合退款條件。",
      input_schema: {
        type: "object",
        properties: {
          order_id: { type: "string", description: "訂單編號，例如 1042" },
          reason: { type: "string", description: "給核准者看的理由，引用查到的事實" },
        },
        required: ["order_id", "reason"],
      },
    },
    run: (input) => {
      stringField(input, "reason");
      const id = stringField(input, "order_id");
      refund(id);
      return `訂單 ${id} 已全額退款`;
    },
  };
}

export const SYSTEM = "你是電商客服。先用工具查清楚事實，再決定怎麼處理。包裹遺失可全額退款。查不到或無法處理時，說明已轉交專人。";

if (import.meta.main) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const result = await runAgent(claude, {
    system: SYSTEM,
    tools: [getOrder, getShipment, refundTool((id) => console.log(`（模擬）退款 ${id}`))],
    approve: async (tool, input) => (await terminal.question(`核准 ${tool} ${JSON.stringify(input)}？(y/n) `)) === "y",
    onStep: (step, content) => {
      for (const b of content) if (b.type === "tool_use") console.log(`第 ${step} 步：${b.name} ${JSON.stringify(b.input)}`);
    },
  }, "訂單 1042 還沒到，我想退款。");
  terminal.close();
  console.log(result.status, result.text);
}
