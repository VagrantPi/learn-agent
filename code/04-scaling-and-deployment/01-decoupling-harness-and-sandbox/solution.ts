import type { Deps, Event, Hands, Sandbox, SessionLog } from "./exercise.ts";

const positive = (name: string, n: number) => {
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} 必須是正整數`);
};

export function createLog(): SessionLog {
  const events: Event[] = [];
  return {
    emit: (event) => void events.push(structuredClone(event)),
    getEvents: (from = 0) => structuredClone(events.slice(from)),
  };
}

export class SandboxDown extends Error {}

export function createHands({ provision, maxSandboxes }: { provision: () => Promise<Sandbox>; maxSandboxes: number }): Hands {
  positive("maxSandboxes", maxSandboxes);
  let current: Sandbox | null = null;
  let used = 0;
  return {
    async execute(name, input) {
      if (!current) {
        if (used >= maxSandboxes) return { ok: false, text: "執行環境已達重建上限" };
        used++;
        try {
          current = await provision();
        } catch {
          return { ok: false, text: "無法建立執行環境" };
        }
      }
      try {
        return { ok: true, text: await current.execute(name, input) };
      } catch (error) {
        if (!(error instanceof SandboxDown)) return { ok: false, text: error instanceof Error ? error.message : String(error) };
        current = null;
        return { ok: false, text: "執行環境中斷，可以再試一次" };
      }
    },
  };
}

export async function step({ log, brain, hands, maxCalls }: Deps): Promise<"continue" | "done"> {
  const events = log.getEvents();
  const last = events.at(-1);
  if (!last) throw new Error("session 是空的");
  if (last.type === "answer" || last.type === "stopped") return "done";
  if (last.type === "call") {
    log.emit({ type: "result", callId: last.callId, ...(await hands.execute(last.name, last.input)) });
    return "continue";
  }
  const calls = events.filter((e) => e.type === "call").length;
  const decision = await brain(events);
  if ("answer" in decision) {
    log.emit({ type: "answer", text: decision.answer });
    return "done";
  }
  if (calls >= maxCalls) {
    log.emit({ type: "stopped", reason: "工具次數已達上限" });
    return "done";
  }
  log.emit({ type: "call", callId: `call_${calls + 1}`, name: decision.call.name, input: decision.call.input });
  return "continue";
}

export async function wake(deps: Deps, maxSteps: number): Promise<"done" | "paused"> {
  positive("maxSteps", maxSteps);
  for (let i = 0; i < maxSteps; i++) if ((await step(deps)) === "done") return "done";
  return "paused";
}
