// 練習：切分標註資料、防止洩漏，再判斷一個 judge 能不能用。

export type Label = "pass" | "fail";
export type Example = { id: string; input: string; human: Label };
export type Splits = { train: Example[]; dev: Example[]; test: Example[] };

/**
 * 把標註過的案例切成三份。
 *
 * - pass 與 fail 分開切，每一種依原本的順序：前 trainPercent% 給 train，接著 devPercent% 給 dev，剩下的給 test。
 *   件數無條件捨去：9 筆的 20% 是 1 筆。
 * - 每一份裡，案例維持在 examples 中的順序。
 * - 以下情況拋出 Error：兩個百分比不是正整數，或加起來是 100 以上；id 重複；
 *   兩筆的 input 去掉前後空白後相同（換個 id 也是同一題，會洩漏）。後兩種的訊息要包含後面那一筆的 id。
 * - 不可以修改傳入的資料。
 */
export function split(examples: Example[], trainPercent: number, devPercent: number): Splits {
  throw new Error("TODO");
}

/** 找出放進 judge prompt、卻不是來自 train 的案例 id。依 promptIds 的順序，每個只列一次。 */
export function findLeaks(splits: Splits, promptIds: string[]): string[] {
  throw new Error("TODO");
}

export type Alignment = {
  bothPass: string[];
  bothFail: string[];
  falseAccept: string[]; // 真人說 fail，judge 說 pass：漏抓壞的
  falseReject: string[]; // 真人說 pass，judge 說 fail：冤枉好的
  invalid: string[]; // judge 的回應不能用
};
/**
 * 對照真人的標註與 judge 的原始回應（JSON 字串），每一格列出案例 id，依 examples 的順序。
 *
 * 有效的回應是 JSON 物件，verdict 是 "pass" 或 "fail"，而且 critique 是有內容的字串（只有空白不算）。
 * 其他都是 invalid，包含沒有回應的案例。不可以猜成 pass 或 fail。
 * replies 裡有 examples 以外的 id 時拋出 Error（訊息要包含它的 id）。
 */
export function align(examples: Example[], replies: Record<string, string>): Alignment {
  throw new Error("TODO");
}

export type Rules = {
  minPerLabel: number; // 真人標註的 pass 與 fail，各至少要有幾筆有效的對照
  maxFalseAccept: number; // 每 100 筆壞的，最多漏抓幾筆，0 到 100
  maxFalseReject: number; // 每 100 筆好的，最多冤枉幾筆，0 到 100
};
/**
 * 依序判斷，前面符合就不看後面：
 *
 * - "fix_format"：有任何 invalid。
 * - "need_more_labels"：真人標註的 pass 或 fail，任何一種少於 minPerLabel 筆。
 * - "unreliable"：漏抓或冤枉的比例超過上限（剛好等於可以）。漏抓的分母是壞的案例，冤枉的分母是好的案例。
 * - "reliable"：其他情況。
 *
 * minPerLabel 不是正整數，或上限不在 0 到 100 之間時拋出 Error。
 */
export function verdict(alignment: Alignment, rules: Rules): "fix_format" | "need_more_labels" | "unreliable" | "reliable" {
  throw new Error("TODO");
}
