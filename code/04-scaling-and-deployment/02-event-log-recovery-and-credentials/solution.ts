import { isDeepStrictEqual } from "node:util";
import type { Event, HttpRequest, HttpResponse, ProxyOptions, State } from "./exercise.ts";

export function replay(events: readonly Event[]): State {
  const state: State = { nextSeq: 1, pending: null, results: [], finished: false };
  const used = new Set<string>();
  for (const e of events) {
    if (e.seq !== state.nextSeq) throw new Error(`事件不連續：應該是 ${state.nextSeq}，收到 ${e.seq}`);
    state.nextSeq++;
    if (state.pending && (e.type === "call" || e.type === "answer")) throw new Error(`${state.pending.callId} 還沒有結果`);
    if (e.type === "call") {
      if (used.has(e.callId)) throw new Error(`callId 重複：${e.callId}`);
      used.add(e.callId);
      state.pending = structuredClone({ callId: e.callId, name: e.name, input: e.input });
    }
    if (e.type === "result") {
      if (state.pending?.callId !== e.callId) throw new Error(`沒有在等這個結果：${e.callId}`);
      state.results.push({ callId: e.callId, text: e.text });
      state.pending = null;
    }
    state.finished = e.type === "answer";
  }
  return state;
}

export function createOnce<T>(run: (input: T) => Promise<string>): (key: string, input: T) => Promise<string> {
  const seen = new Map<string, { input: T; result: Promise<string> }>();
  return async (key, input) => {
    if (key.trim() === "") throw new Error("缺少 idempotency key");
    const before = seen.get(key);
    if (before) {
      if (!isDeepStrictEqual(before.input, input)) throw new Error("同一把 key 的內容不同");
      return before.result;
    }
    const result = run(input);
    seen.set(key, { input: structuredClone(input), result });
    try {
      return await result;
    } catch (error) {
      seen.delete(key);
      throw error;
    }
  };
}

const parse = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

export function createProxy({ credentials, send, log }: ProxyOptions): (request: HttpRequest) => Promise<HttpResponse> {
  const forward = async (request: HttpRequest, url: URL | null): Promise<HttpResponse> => {
    const denied = { status: 403, body: "不允許連到這個目的地" };
    if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return denied;
    if (!credentials.some((c) => c.allowedHosts.includes(url.hostname))) return denied;
    const values = Object.values(request.headers);
    const needed = credentials.filter((c) => values.some((v) => v.includes(c.placeholder)));
    if (needed.some((c) => !c.allowedHosts.includes(url.hostname))) return denied;

    const fill = (value: string) => needed.reduce((text, c) => text.replaceAll(c.placeholder, () => c.secret), value);
    const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, fill(value)]));
    try {
      const { status, body } = await send({ url: request.url, headers, body: request.body });
      return { status, body: credentials.reduce((text, c) => text.replaceAll(c.secret, "[已遮罩]"), body) };
    } catch {
      return { status: 502, body: "連線失敗" };
    }
  };
  return async (request) => {
    const url = parse(request.url);
    const response = await forward(request, url);
    log(`${url?.hostname ?? "無效網址"} ${response.status}`);
    return response;
  };
}
