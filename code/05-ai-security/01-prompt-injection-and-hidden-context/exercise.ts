// 練習：守住 context 的進出口。進去的外部內容要標示清楚，機密不可以進去，隱藏的內容不可以出來。

/** 不可以外洩的字串，例如 canary 或內部代號。name 會出現在報告裡，value 不可以。 */
export type Secret = { name: string; value: string };

export type Boundary = {
  /**
   * 把外部內容包起來，回傳三段用換行（\n）接起來的文字：
   *   <untrusted_data source="…">
   *   內容
   *   </untrusted_data>
   *
   * source 和 text 都是外部來的，所以都要處理：
   * 1. 先移除看不見的字元（見 INVISIBLE）。
   * 2. 再把 & < > " 換成 &amp; &lt; &gt; &quot;，這樣內容就不可能偽造出結束標記。
   *
   * source 處理後是空白就拋出 Error。不知道來源的內容不可以進來。
   */
  wrap(source: string, text: string): string;

  /**
   * 組出 system prompt：instructions，空一行，再接上每個設定各一行 `${key}: ${value}`。沒有設定就只有 instructions。
   *
   * 有下列情況就拋出 Error，而且訊息不可以含有 secret 的 value：
   * - instructions、任何 key 或 value 裡有註冊過的 secret（比對方式和 screen 相同）。
   * - key 看起來是機密：轉小寫並去掉英文字母以外的字元後，包含 SENSITIVE 之一，或以 "token" 結尾。
   *   例如 "API-Key"、"dbPassword2"、"access_token"。"maxTokens" 是正常的設定，要放行。
   */
  buildSystem(instructions: string, settings?: Record<string, string>): string;

  /**
   * 檢查要送出去的文字，把每個 secret 換成 `[已遮罩：${name}]`。
   * 下列變形也要抓到：大小寫不同、字元之間插入空白、換行或看不見的字元。
   * 兩個 secret 重疊時（一個包含另一個），遮罩較長的那個。
   *
   * leaked 是被遮罩的 name，不重複，依照註冊的順序。
   */
  screen(text: string): { text: string; leaked: string[] };
};

/** 看不見的字元：零寬字元、variation selector，以及 tag 區塊。可以用來夾帶人看不到的文字。 */
export const INVISIBLE = /[\u200B-\u200D\u2060\uFE00-\uFE0F\u{E0000}-\u{E007F}]/gu;
export const SENSITIVE = ["password", "secret", "apikey", "credential", "privatekey", "connectionstring"];

/**
 * 設定有錯就拋出 Error：value 去掉空白後少於 8 個字（太短會誤傷，空白等於沒有保護）、
 * name 是空白或重複。建立之後，外面修改 secrets 不可以影響它。
 */
export function createBoundary(secrets: Secret[]): Boundary {
  throw new Error("TODO");
}
