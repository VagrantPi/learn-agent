import type { Outcome, Session, State, Turn, VoiceEvent } from "./exercise.ts";

export function createVoiceSession({ turnTimeoutMs }: { turnTimeoutMs: number }): Session {
  if (!Number.isFinite(turnTimeoutMs) || turnTimeoutMs <= 0) throw new Error("turnTimeoutMs 必須大於 0");
  const turns: Turn[] = [];
  let state: State = "idle", clock = 0, speechEnd = 0;

  const startTurn = () => {
    turns.push({ generationId: turns.length + 1, status: "active", text: "", chunks: [], dropped: 0, firstAudioMs: null, totalMs: null });
    state = "listening";
  };

  function handle(event: VoiceEvent): Outcome {
    let cancel: number | null = null;
    const accept = (): Outcome => ({ accepted: true, reason: null, state, cancel });
    const reject = (reason: Outcome["reason"]): Outcome => ({ accepted: false, reason, state, cancel });

    if (!Number.isFinite(event.at) || event.at < clock) return reject("bad_time");
    clock = event.at;

    const active = turns.at(-1);
    if (active && state === "thinking" && clock - speechEnd >= turnTimeoutMs) {
      active.status = "timeout";
      cancel = active.generationId;
      state = "idle";
    }

    if ("generationId" in event) {
      const turn = turns[event.generationId - 1];
      if (!turn) return reject("illegal");
      if (turn.status !== "active") {
        if (event.type !== "reply_end") turn.dropped++;
        return reject("stale");
      }
      if (state !== "speaking" && (state !== "thinking" || event.type === "reply_end")) return reject("illegal");
      if (event.type === "text") turn.text += event.text;
      else if (event.type === "audio") {
        turn.firstAudioMs ??= clock - speechEnd;
        turn.chunks.push(event.chunk);
        state = "speaking";
      } else {
        turn.totalMs = clock - speechEnd;
        turn.status = "done";
        state = "idle";
      }
      return accept();
    }

    if (event.type === "tick") return accept();
    if (event.type === "speech_end") {
      if (state !== "listening") return reject("illegal");
      speechEnd = clock;
      state = "thinking";
      return accept();
    }
    if (state === "listening" || (event.type === "speech_start" && state !== "idle")) return reject("illegal");
    if (state !== "idle") {
      active!.status = "interrupted";
      cancel = active!.generationId;
    }
    startTurn();
    return accept();
  }

  return { handle, report: () => structuredClone(turns) };
}
