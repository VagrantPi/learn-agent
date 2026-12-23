import { stringField, type Tool } from "../../shared/tools.ts";

export function rememberTool(notes: string[]): Tool {
  return {
    spec: {
      name: "remember",
      description: "記住客人的長期偏好或個人情況，供以後的對話使用。一次性的問題不要記。",
      input_schema: {
        type: "object",
        properties: { note: { type: "string", description: "一句話，例如：客人習慣超商取貨" } },
        required: ["note"],
      },
    },
    run: (input) => {
      notes.push(stringField(input, "note"));
      return "已記住";
    },
  };
}

export function notesBlock(notes: string[]): string {
  return notes.length ? ["已知的客人資訊：", ...notes.map((n) => `- ${n}`)].join("\n") : "";
}
