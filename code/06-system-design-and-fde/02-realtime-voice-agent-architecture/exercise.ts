// 練習：語音對話的狀態機。輸入是一連串帶時間的事件，沒有真的音訊，也沒有模型。

export type State = "idle" | "listening" | "thinking" | "speaking";
/** at 是毫秒。text 與 audio 是 LLM 和 TTS 的產出，可能很晚才送到。 */
export type VoiceEvent =
  | { type: "speech_start"; at: number }
  | { type: "speech_end"; at: number }
  | { type: "barge_in"; at: number }
  | { type: "text"; at: number; generationId: number; text: string }
  | { type: "audio"; at: number; generationId: number; chunk: string }
  | { type: "reply_end"; at: number; generationId: number }
  | { type: "tick"; at: number };

export type Outcome = {
  accepted: boolean;
  reason: "stale" | "bad_time" | "illegal" | null; // 接受時是 null
  state: State; // 處理完之後的狀態
  cancel: number | null; // 這個事件讓哪一輪作廢。呼叫端要停掉它的 LLM 與 TTS，並清空播放緩衝
};
export type Turn = {
  generationId: number;
  status: "active" | "done" | "interrupted" | "timeout";
  text: string; // 接受的 text，依序接起來
  chunks: string[]; // 接受的 audio
  dropped: number; // 屬於這一輪、但太晚到而丟掉的 text 與 audio
  firstAudioMs: number | null; // speech_end 到第一段聲音
  totalMs: number | null; // speech_end 到 reply_end
};
export type Session = { handle: (event: VoiceEvent) => Outcome; report: () => Turn[] };

/**
 * 建立一通電話。一開始是 idle，沒有任何一輪。turnTimeoutMs 必須是正的有限數字，否則拋出錯誤。
 *
 * 每個事件依這個順序處理：
 * 一、時間。at 不是有限數字、是負數，或比上一個時間合法的事件更早：拒絕，"bad_time"，什麼都不改變。
 *     時間合法就往前推進，即使事件後來因為別的原因被拒絕。時間相同是合法的。
 * 二、逾時。正在 thinking，而且 at 距離 speech_end 已經大於或等於 turnTimeoutMs：
 *     這一輪變成 "timeout"，狀態變成 idle，cancel 是它的編號。然後繼續用新的狀態處理這個事件。
 * 三、過期。text、audio、reply_end 的 generationId 屬於已經結束的一輪（不是 "active"）：拒絕，"stale"。
 *     text 與 audio 要算進那一輪的 dropped，reply_end 不算。
 * 四、依狀態處理。不在表裡的，以及從來沒出現過的 generationId：拒絕，"illegal"。
 *
 *     事件          可以發生的狀態         之後
 *     speech_start  idle                  listening，開始新的一輪
 *     barge_in      thinking、speaking    listening，舊的一輪變成 "interrupted"，cancel 是它的編號，並開始新的一輪
 *     barge_in      idle                  當成 speech_start。使用者已經開口，不可以漏掉
 *     speech_end    listening             thinking
 *     text          thinking、speaking    狀態不變
 *     audio         thinking、speaking    speaking
 *     reply_end     speaking              idle，這一輪變成 "done"
 *     tick          任何狀態               狀態不變，只用來檢查逾時
 *
 * 新的一輪編號從 1 開始，每次加 1。report 依編號排列，回傳複本。
 */
export function createVoiceSession(options: { turnTimeoutMs: number }): Session {
  throw new Error("TODO");
}
