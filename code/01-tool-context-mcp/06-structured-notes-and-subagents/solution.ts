import { runAgent, type AgentTool } from "../../00-foundations/08-agent-loop/main.ts";
import { ask, type Llm } from "../../shared/llm.ts";
import { approxTokens } from "../../shared/tokens.ts";
import type { Note, Notes, Project } from "./exercise.ts";
import { SUBAGENT_SYSTEM, type Disk } from "./main.ts";

const FILE = "notes.json";

export function openNotes(disk: Disk): Notes {
  const all = () => JSON.parse(disk.get(FILE) ?? "[]") as Note[];
  return {
    all,
    save: (note) => {
      const notes = all();
      const at = notes.findIndex((n) => n.id === note.id);
      if (at === -1) notes.push(note);
      else notes[at] = note;
      disk.set(FILE, JSON.stringify(notes));
    },
  };
}

export async function runSubagent(llm: Llm, tools: AgentTool[], question: string, maxTokens: number): Promise<string> {
  const result = await runAgent(llm, { system: SUBAGENT_SYSTEM, tools, approve: async () => false }, question);
  if (result.status !== "done") throw new Error(`調查沒有做完：${result.status}`);
  const size = approxTokens(result.text);
  if (size > maxTokens) throw new Error(`摘要約 ${size} tokens，超過上限 ${maxTokens}`);
  return result.text;
}

export async function runProject({ goal, questions, disk, lead, sub, tools, maxSummaryTokens, maxRuns }: Project) {
  const notes = openNotes(disk);
  const finding = (id: string) => notes.all().find((n) => n.id === id && n.status === "done");

  for (const { id, question } of questions.filter((q) => !finding(q.id)).slice(0, maxRuns)) {
    try {
      notes.save({ id, status: "done", text: await runSubagent(sub, tools, question, maxSummaryTokens) });
    } catch (error) {
      notes.save({ id, status: "failed", text: String(error) });
    }
  }

  const remaining = questions.filter((q) => !finding(q.id)).map((q) => q.id);
  if (remaining.length) return { status: "paused" as const, remaining };

  const findings = questions.map((q) => `- ${q.question} ${finding(q.id)!.text}`).join("\n");
  const answer = await ask(lead, "根據調查結論回答目標。結論不足以回答時，說明還缺什麼。", `目標：${goal}\n\n調查結論：\n${findings}`);
  return { status: "done" as const, answer };
}
