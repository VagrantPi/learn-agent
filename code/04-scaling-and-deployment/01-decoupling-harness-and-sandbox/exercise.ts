// 練習：做一個隨時可以被關掉、換一台機器就能接續的 harness。

export type Event =
  | { type: "user"; text: string }
  | { type: "call"; callId: string; name: string; input: unknown } // 模型要求執行工具
  | { type: "result"; callId: string; ok: boolean; text: string }
  | { type: "answer"; text: string } // 模型回答，做完了
  | { type: "stopped"; reason: string }; // 達到上限，停下來

export type SessionLog = {
  emit(event: Event): void;
  /** 從第 from 筆開始（從 0 算起），預設全部。 */
  getEvents(from?: number): Event[];
};

/** 建立只能新增的紀錄。傳入的事件和拿到的陣列，之後怎麼修改都不可以影響紀錄。 */
export function createLog(): SessionLog {
  throw new Error("TODO");
}

export type Sandbox = { execute(name: string, input: unknown): Promise<string> };
/** 代表 sandbox 整個沒有回應。其他錯誤只是這次的工具失敗，sandbox 還能用。 */
export class SandboxDown extends Error {}
export type Hands = { execute(name: string, input: unknown): Promise<{ ok: boolean; text: string }> };

/**
 * 管理 sandbox。execute 永遠不拋出錯誤，失敗一律回傳 ok: false。
 *
 * - 第一次 execute 才呼叫 provision，之後重複使用同一個。
 * - 成功：{ ok: true, text: 結果 }。
 * - 一般錯誤：{ ok: false, text: 錯誤的 message }，保留這個 sandbox。
 * - SandboxDown：{ ok: false, text: "執行環境中斷，可以再試一次" }，丟掉這個 sandbox。
 *   不可以自己重跑，要不要再試由模型決定。下次 execute 才建立新的。
 * - provision 拋出錯誤：{ ok: false, text: "無法建立執行環境" }。這也算用掉一次。
 * - 呼叫過 provision maxSandboxes 次之後，還需要新的：不再呼叫，
 *   回傳 { ok: false, text: "執行環境已達重建上限" }。
 *
 * maxSandboxes 不是正整數就拋出 Error。
 */
export function createHands(options: { provision: () => Promise<Sandbox>; maxSandboxes: number }): Hands {
  throw new Error("TODO");
}

export type Decision = { call: { name: string; input: unknown } } | { answer: string };
export type Deps = {
  log: SessionLog;
  /** 模型。收到到目前為止的全部事件，決定下一步。 */
  brain: (events: Event[]) => Promise<Decision>;
  hands: Hands;
  maxCalls: number; // 整個 session 最多要求幾次工具
};

/**
 * 推進一步。只看 log 決定要做什麼，不可以把進度存在別的地方。每次最多寫入一筆事件。
 *
 * 看最後一筆事件：
 * - "answer" 或 "stopped"：回傳 "done"，不寫入，也不呼叫任何東西。
 * - "call"：還沒有結果。交給 hands 執行，寫入 "result"，回傳 "continue"。
 * - "user" 或 "result"：呼叫 brain。
 *     回答 → 寫入 "answer"，回傳 "done"。
 *     要求工具 → 寫入 "call"，回傳 "continue"。callId 是 `call_${整個 session 的第幾次}`，從 1 開始。
 *     要求工具，但 log 裡已經有 maxCalls 次 → 不寫入 "call"，改寫入 { type: "stopped", reason: "工具次數已達上限" }，回傳 "done"。
 *
 * log 是空的：拋出 Error。brain 拋出錯誤：直接往外拋，log 維持原樣，下次可以從同一步再來。
 */
export async function step(deps: Deps): Promise<"continue" | "done"> {
  throw new Error("TODO");
}

/** 一直推進到 "done"，或走了 maxSteps 步，回傳 "paused"。maxSteps 不是正整數就拋出 Error。 */
export async function wake(deps: Deps, maxSteps: number): Promise<"done" | "paused"> {
  throw new Error("TODO");
}
