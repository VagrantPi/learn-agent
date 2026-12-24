// 練習：從事件紀錄算出進度、讓副作用只發生一次，並守住金鑰的出口。

export type Event = { seq: number } & (
  | { type: "user"; text: string }
  | { type: "call"; callId: string; name: string; input: unknown }
  | { type: "result"; callId: string; text: string }
  | { type: "answer"; text: string }
);
export type State = {
  nextSeq: number; // 下一筆事件的序號
  pending: { callId: string; name: string; input: unknown } | null; // 要求了，但還沒有結果的工具
  results: { callId: string; text: string }[]; // 已經有結果的，依順序
  finished: boolean; // 最後一筆是不是 answer
};

/**
 * 從頭讀一次事件，算出目前的進度。沒有事件時：{ nextSeq: 1, pending: null, results: [], finished: false }。
 *
 * 紀錄不合理就拋出 Error，不可以猜或跳過：
 * - seq 必須從 1 開始，每筆剛好加 1。缺號、重複、順序顛倒都不行，也不可以自己重新排序。
 * - 還有工具沒有結果時，不可以出現 "call" 或 "answer"。"user" 可以，客人隨時會補充。
 * - "result" 的 callId 必須是正在等待的那一個。
 * - callId 不可以重複使用。
 *
 * 之後修改回傳的 State，不可以影響傳入的事件。
 */
export function replay(events: readonly Event[]): State {
  throw new Error("TODO");
}

/**
 * 包裝一個有副作用的操作，同一把 key 只成功執行一次。
 *
 * - 同一把 key、同樣的 input：不再執行，回傳上次的結果。欄位順序不同，仍然是同樣的 input。
 * - 同一把 key、不同的 input：拋出 Error。
 * - 第一次還沒做完，第二次就來了：等同一個結果，不可以執行兩次。
 * - run 拋出錯誤：往外拋，並忘記這把 key，之後可以再試。這裡假設拋出錯誤代表「確定沒有執行」。
 * - key 是空的（只有空白也算）：拋出 Error。
 */
export function createOnce<T>(run: (input: T) => Promise<string>): (key: string, input: T) => Promise<string> {
  throw new Error("TODO");
}

export type Credential = {
  placeholder: string; // 沙盒裡看得到的假值
  secret: string; // 真的金鑰
  allowedHosts: string[]; // 這把金鑰可以送去哪些主機，都是小寫
};
export type HttpRequest = { url: string; headers: Record<string, string>; body: string };
export type HttpResponse = { status: number; body: string };
export type ProxyOptions = {
  credentials: Credential[]; // 只有這個 session 的憑證
  send: (request: HttpRequest) => Promise<HttpResponse>; // 真的送出去。不會自動跟隨轉址
  log: (line: string) => void;
};

/**
 * 沙盒對外的唯一出口。回傳的函式永遠不拋出錯誤。
 *
 * 1. 檢查目的地。以下任何一項不符，回傳 { status: 403, body: "不允許連到這個目的地" }，不可以呼叫 send：
 *    - url 可以解析、是 https、沒有帳號密碼（https://user:pass@host）、沒有指定其他 port。
 *    - 主機名稱和某一把憑證的 allowedHosts 完全相同。子網域不算。
 *    - header 裡用到的每一個佔位符，它的 allowedHosts 都包含這個主機。
 * 2. 把 header 值裡的佔位符換成真的金鑰。url 和 body 維持原樣。不可以修改傳入的 request。
 * 3. 呼叫 send 一次。拋出錯誤就回傳 { status: 502, body: "連線失敗" }，不可以把錯誤內容交給沙盒。
 * 4. 回應的 body 裡如果有任何一把憑證的 secret，全部換成 "[已遮罩]"。
 * 5. 每個請求寫一行 log：`${主機名稱} ${status}`。url 無法解析時，主機名稱寫 "無效網址"。
 */
export function createProxy(options: ProxyOptions): (request: HttpRequest) => Promise<HttpResponse> {
  throw new Error("TODO");
}
