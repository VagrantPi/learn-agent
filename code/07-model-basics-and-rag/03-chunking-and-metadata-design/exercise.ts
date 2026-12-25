// 練習：把文件切成段落，並讓每一段帶著來源、權限與版本。長度都以「字」計算，不是 token。

export type Doc = {
  id: string;
  tenantId: string;
  roles: string[]; // 哪些角色可以讀
  version: string;
  effectiveFrom: string; // 生效日，YYYY-MM-DD
  text: string; // Markdown
};
export type Chunk = {
  id: string; // `${docId}@${version}#${index}`，例如 "refund@v2#0"
  docId: string;
  tenantId: string;
  roles: string[];
  version: string;
  effectiveFrom: string;
  section: string[]; // 標題的路徑，例如 ["退貨規定", "生鮮食品"]。第一個標題之前是 []
  index: number; // 在整份文件裡的順序，從 0 開始，跨章節連續
  text: string;
  oversized: boolean; // 不能切斷的程式碼或表格，長度超過 chunkSize
};
export type Options = { chunkSize: number; overlap: number };

/**
 * 一、檢查，不符合就拋出錯誤：
 *     - id、tenantId、version、text 不可以是空白。roles 至少一個，而且不可以有空白的角色。
 *     - effectiveFrom 要是真的存在的日期，"2027-02-30" 不行。
 *     - chunkSize 是 1 以上的整數；overlap 是 0 以上、小於 chunkSize 的整數。
 *     - 只有標題、沒有內容的文件也要拒絕。
 * 二、把文件拆成區塊（\r\n 先換成 \n）：
 *     - 標題：1 到 6 個 # 加一個空格。標題不放進 text，只更新 section：同級或更深的舊標題要移除。
 *     - 程式碼：從 ``` 開頭的那行，到下一個 ``` 開頭的那行，包含這兩行。裡面的空行、# 和 | 都是程式碼。
 *       沒有結尾就到文件最後。
 *     - 表格：連續、以 | 開頭的行。
 *     - 段落：其他連續的非空行。遇到空行、標題、程式碼或表格就結束。
 * 三、組成段落：
 *     - 不可以跨越標題合併。
 *     - 同一個標題底下，依序把區塊用 "\n\n" 接起來，總長不超過 chunkSize 就放在一起。
 *     - 程式碼和表格超過 chunkSize：自己一段，不切斷，oversized 是 true。其他情況都是 false。
 *     - 一般段落超過 chunkSize：每 chunkSize 個字切一片，下一片的開頭重複上一片最後 overlap 個字。
 *       切到結尾就停，不可以多出一片全是重複的內容。每一片自成一段，不和前後的區塊合併。
 * 四、一個 emoji（例如 "😀"）算一個字，不可以切成兩半。用 Array.from(text) 計算。
 * 五、不可以修改 doc。回傳的每一段互相獨立，改其中一段的 roles 或 section，不影響其他段和 doc。
 */
export function chunkDocument(doc: Doc, options: Options): Chunk[] {
  throw new Error("TODO");
}
