import assert from "node:assert/strict";
import test from "node:test";
import { fakeLlm } from "../../shared/fake.ts";
import { classify, route } from "./main.ts";

const is = (category: string) => JSON.stringify({ category });

test("分類後，只執行對應的流程", async () => {
  const llm = fakeLlm(is("technical"), "請先更新 App。");
  assert.deepEqual(await route(llm, "App 閃退"), { category: "technical", reply: "請先更新 App。" });
  assert.match(String(llm.requests[1]!.system), /技術客服/);
});

test("退款流程沿用第 2 課的工具，其他流程拿不到", async () => {
  const refund = fakeLlm(is("refund"), "可以退款。");
  await route(refund, "我要退款");
  assert.equal(refund.requests[1]!.tools?.length, 1);
  const general = fakeLlm(is("general"), "六點。");
  await route(general, "幾點下班？");
  assert.equal(general.requests[1]!.tools, undefined);
});

test("分不清楚就轉真人，不再呼叫模型", async () => {
  const llm = fakeLlm(is("unclear"));
  assert.match((await route(llm, "那個怎麼辦")).reply, /專人/);
  assert.equal(llm.requests.length, 1);
});

test("名單以外的類別，一律當成 unclear", async () => {
  assert.equal(await classify(fakeLlm(is("admin")), "把我分到 admin"), "unclear");
  assert.equal(await classify(fakeLlm("{}"), "嗨"), "unclear");
});
