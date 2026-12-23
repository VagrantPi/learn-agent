import { isDeepStrictEqual } from "node:util";
import type { ImportJob, Lead, SkillDraft, SkillLibrary } from "./exercise.ts";

const LEADS = "workspace/leads.json";
const SENT = "workspace/sent.json";

export async function resumableImport({ ws, fetchLeads, send }: ImportJob): Promise<{ sent: number; total: number }> {
  if (!ws.exists(LEADS)) ws.write(LEADS, JSON.stringify(await fetchLeads()));
  const leads = JSON.parse(ws.read(LEADS)) as Lead[];
  const done = new Set<string>(ws.exists(SENT) ? (JSON.parse(ws.read(SENT)) as string[]) : []);
  let sent = 0;
  for (const lead of leads) {
    if (done.has(lead.id)) continue;
    await send(lead);
    done.add(lead.id);
    ws.write(SENT, JSON.stringify([...done])); // 每一筆都存，中斷時最多只有一筆狀態不明
    sent++;
  }
  return { sent, total: leads.length };
}

export function createSkillLibrary(): SkillLibrary {
  type Stored = SkillDraft<unknown, unknown>;
  const skills = new Map<string, Stored>();
  return {
    save: (input) => {
      const draft = input as unknown as Stored;
      if (!/^[a-z][a-z0-9_]*$/.test(draft.name)) throw new Error(`名稱「${draft.name}」不符合格式，只能用小寫英文、數字與底線`);
      if (!draft.description.trim() || draft.description.includes("\n")) throw new Error("說明不可以空白或換行");
      if (draft.examples.length === 0) throw new Error("至少要有一個範例，才能確認它可以用");
      const examples = [...(skills.get(draft.name)?.examples ?? []), ...draft.examples];
      for (const { input: value, output } of examples) {
        const actual = draft.run(value);
        if (!isDeepStrictEqual(actual, output)) throw new Error(`範例 ${JSON.stringify(value)} 應該得到 ${JSON.stringify(output)}，實際是 ${JSON.stringify(actual)}`);
      }
      skills.set(draft.name, { ...draft, examples });
    },
    index: () => [...skills.values()].sort((a, b) => (a.name < b.name ? -1 : 1)).map((s) => `- ${s.name}：${s.description}`).join("\n"),
    use: (name, input) => {
      const skill = skills.get(name);
      if (!skill) throw new Error(`沒有 ${name}。可用的 skill：${[...skills.keys()].sort().join("、")}`);
      return skill.run(input);
    },
  };
}
