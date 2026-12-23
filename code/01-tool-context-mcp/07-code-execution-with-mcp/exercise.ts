// 練習：做一個執行環境，讓模型寫的程式能處理個資，但模型自己看不到。
import type { McpTool } from "./main.ts";

/**
 * 找出名稱、server 或說明包含 query 的工具（不分大小寫），一個工具一段，用換行隔開：
 * - name：    crm.addTag
 * - summary： crm.addTag：替一位客戶加上標籤。
 * - full：    完整的定義，可以用 main.ts 的 toolFile
 * 找不到時不要拋出錯誤，回傳一句說明，並列出所有 server 的名稱（不重複）。
 */
export function searchTools(catalog: McpTool[], query: string, detail: "name" | "summary" | "full"): string {
  throw new Error("TODO");
}

export type Vault = {
  mask: (text: string) => string;
  unmask: (text: string) => string;
};

/**
 * 個資保險箱：
 * - mask：把 Email 換成 [EMAIL_1]，台灣手機號碼（09 開頭共 10 碼，可以有連字號，例如 0912-345-678）換成 [PHONE_1]
 *   同一個值永遠得到同一個代號，不同的值編號往上加，Email 與電話分開編號
 * - unmask：把代號換回原本的值。不認得的代號保持原樣
 */
export function createVault(): Vault {
  throw new Error("TODO");
}

export type Servers = Record<string, Record<string, (input: Record<string, string>) => Promise<unknown>>>;
export type Script = (servers: Servers, log: (value: unknown) => void) => Promise<void>;

/**
 * 執行一段程式，回傳要給模型看的文字。
 * - 呼叫工具前，把參數裡的代號換回真正的值。工具的結果原樣交給程式，因為還在執行環境裡
 * - log 的內容依序用換行接起來。不是字串的值先轉成 JSON。全部都要先 mask
 * - approxTokens 超過 maxTokens 時，只保留放得下的前幾行，最後一行說明省略了幾行，並建議先篩選再輸出。
 *   含說明在內不可以超過上限；一行都放不下時，只回傳說明（這時可以超過上限）
 * - 程式拋出錯誤時，不要往外拋。在已經輸出的內容後面加上一行「錯誤：…」。錯誤訊息也可能有個資，同樣要 mask，
 *   而且無論如何都不可以被省略
 */
export async function runScript(script: Script, catalog: McpTool[], vault: Vault, maxTokens: number): Promise<string> {
  throw new Error("TODO");
}
