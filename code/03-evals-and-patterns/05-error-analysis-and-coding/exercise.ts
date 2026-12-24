// 練習：把審查結果整理成失敗分類表，不漏掉任何一筆，也不混用兩種比例。

export type Mode = { name: string; severity: 1 | 2 | 3 }; // 3 最嚴重
export type Review = { traceId: string; verdict: "pass" | "fail"; modes: string[] }; // 一筆可以有多種失敗

export type Coverage = {
  unreviewed: string[]; // 沒有審查的 trace
  unlabeled: string[]; // 判定 fail，卻沒有標籤
  contradictory: string[]; // 判定 pass，卻有標籤
  unknown: { traceId: string; mode: string }[]; // 標籤不在分類表裡
};
/**
 * 檢查審查有沒有做完。只回報問題，不自動修正。
 *
 * - unreviewed 依 traceIds 的順序，其他依 reviews 的順序。unknown 裡同一筆的同一個標籤只列一次。
 * - 不管 verdict 是什麼，標籤都要檢查是不是在分類表裡。
 * - 以下情況拋出 Error：traceIds 是空的或有重複；分類名稱重複；同一筆 trace 審查了兩次；
 *   審查了不在 traceIds 裡的 trace（後兩種的訊息要包含它的 id）。
 */
export function checkCoverage(traceIds: string[], modes: Mode[], reviews: Review[]): Coverage {
  throw new Error("TODO");
}

export type Row = {
  mode: string;
  count: number; // 幾筆 trace 有這種失敗。同一筆重複標同一種，只算一次
  shareOfFailed: number; // 占「失敗的 trace」多少，0 到 1。沒有失敗時是 0
  shareOfAll: number; // 占「全部的 trace」多少，0 到 1
  priority: number; // count × severity
};
/**
 * 整理成表格，priority 高的在前面；相同時，維持 modes 原本的順序。沒有發生的分類也要列出，count 是 0。
 * checkCoverage 有回報任何問題時拋出 Error：沒審查完的數字不能用。
 * 不可以修改傳入的資料。
 */
export function summarize(traceIds: string[], modes: Mode[], reviews: Review[]): { traces: number; failed: number; rows: Row[] } {
  throw new Error("TODO");
}

/**
 * 可以停止讀了嗎？reviews 依審查的順序排列。
 * 最近 window 筆都沒有出現「第一次看到」的分類，就回傳 true。
 * 還沒有比 window 更多筆（剛好 window 筆也算）時，沒有更早的資料可以比較，回傳 false。
 * window 不是正整數時拋出 Error。
 */
export function isSaturated(reviews: Review[], window: number): boolean {
  throw new Error("TODO");
}
