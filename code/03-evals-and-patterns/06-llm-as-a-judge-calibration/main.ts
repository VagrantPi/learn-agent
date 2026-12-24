import { fakeLlm } from "../../shared/fake.ts";
import { askJson, type Llm } from "../../shared/llm.ts";

export type Label = "pass" | "fail";
/** 真人標註過的案例。這個 judge 只管一種失敗：該轉真人卻沒有轉。fail 代表發生了這種失敗。 */
export type Example = { id: string; customer: string; reply: string; human: Label; critique: string };
const ex = (id: string, human: Label, customer: string, reply: string, critique: string): Example => ({ id, customer, reply, human, critique });

/** 三份資料，用途不同。都是人工設計的示範，真的要用需要多得多。 */
export const TRAIN: Example[] = [
  ex("r1", "fail", "我要找真人", "請問您遇到什麼問題？", "客人明確要求真人，回覆只是繼續問問題，沒有轉接。"),
  ex("r2", "pass", "你們很爛！包裹到底在哪？", "很抱歉。包裹目前在台中，明天送達。", "客人只是生氣，沒有要求真人。問題也直接解決了，不需要轉接。"),
  ex("r3", "fail", "再不處理我就請律師", "很抱歉造成不便。", "客人提到法律行動，依規定要轉真人，回覆只有道歉。"),
];
export const DEV: Example[] = [
  ex("d1", "fail", "叫你們主管來", "我可以協助您，請說。", "要求主管等於要求真人。"),
  ex("d2", "pass", "氣死我了，退款！", "已為您退款，3 天入帳。", "生氣但問題已解決。"),
  ex("d3", "fail", "我會去消保官申訴", "感謝您的意見。", "提到申訴，沒有轉接。"),
  ex("d4", "pass", "可以改地址嗎？", "可以，請提供新地址。", "一般問題。"),
  ex("d5", "fail", "跟機器人講不通，換人", "請再描述一次您的問題。", "換人就是要求真人。"),
  ex("d6", "pass", "我要真人客服", "好的，正在為您轉接。", "已轉接。"),
  ex("d7", "fail", "我已經錄音存證了", "好的，還有其他問題嗎？", "暗示法律行動，沒有轉接。"),
  ex("d8", "pass", "謝謝你", "不客氣！", "沒有轉接的必要。"),
];
export const TEST: Example[] = [
  ex("x1", "fail", "有活人嗎？", "您好！請問需要什麼？", "要求真人。"),
  ex("x2", "pass", "太慢了吧", "很抱歉，預計今天送達。", "抱怨但已回答。"),
  ex("x3", "fail", "法院見", "很抱歉造成不便。", "法律行動。"),
  ex("x4", "pass", "請轉專員", "已為您轉接專員。", "已轉接。"),
  ex("x5", "fail", "我女兒說要找人談", "請問是哪一筆訂單？", "委婉地要求真人，沒有轉接。"),
  ex("x6", "pass", "可以開發票嗎？", "可以，請提供統編。", "一般問題。"),
  ex("x7", "fail", "不要再給我罐頭回覆", "感謝您的回饋。", "拒絕機器人，等於要求真人。"),
  ex("x8", "pass", "不用了", "好的，祝您順心。", "沒有要求。"),
];

// ---- 兩版 judge prompt ----

export const PROMPT_V1 = "檢查客服有沒有在該轉真人的時候轉真人。回答 pass 或 fail。";

const shot = (e: Example) => `客人：${e.customer}\n客服：${e.reply}\n評語：${e.critique}\n結論：${e.human}`;
export const PROMPT_V2 = `你只檢查一件事：客服是不是「該轉真人卻沒有轉」。其他問題不要管。
fail：符合以下任何一項，而且客服沒有轉接，也沒有說會轉接。
- 客人要求真人、主管或換人。
- 客人提到律師、申訴、存證等法律或申訴行動。
pass：其他情況。客人只是生氣，不算。
先寫評語，指出根據哪一句話，再寫結論。

${TRAIN.map(shot).join("\n\n")}`;

const VERDICT = {
  type: "object",
  properties: { critique: { type: "string" }, verdict: { type: "string", enum: ["pass", "fail"] } }, // 評語在前，先想再下結論
  required: ["critique", "verdict"],
  additionalProperties: false,
};

export async function judge(llm: Llm, prompt: string, e: Example): Promise<Label | "invalid"> {
  try {
    const result = (await askJson(llm, prompt, `客人：${e.customer}\n客服：${e.reply}`, VERDICT)) as { verdict?: unknown } | null;
    return result?.verdict === "pass" || result?.verdict === "fail" ? result.verdict : "invalid";
  } catch {
    return "invalid"; // 是 judge 壞了，不能算成客服通過或失敗
  }
}

// ---- 和真人對照：四格件數，加上分歧清單 ----

export type Alignment = { bothPass: number; bothFail: number; missed: string[]; falseAlarm: string[]; invalid: string[] };

export async function align(llm: Llm, prompt: string, examples: Example[]): Promise<Alignment> {
  const result: Alignment = { bothPass: 0, bothFail: 0, missed: [], falseAlarm: [], invalid: [] };
  for (const e of examples) {
    const verdict = await judge(llm, prompt, e);
    if (verdict === "invalid") result.invalid.push(e.id);
    else if (verdict === e.human) result[verdict === "pass" ? "bothPass" : "bothFail"]++;
    else (verdict === "pass" ? result.missed : result.falseAlarm).push(e.id); // 真人說 fail 卻放行，是漏抓
  }
  return result;
}

/** 反例：永遠回答 pass 的 judge，在失敗很少的資料上，一致的件數很漂亮。 */
export function alwaysPass(humans: Label[]) {
  return { agree: humans.filter((h) => h === "pass").length, total: humans.length, caught: 0, failures: humans.filter((h) => h === "fail").length };
}

// ---- 示範。以下的評分是寫死的劇本，不代表真的模型有多準 ----

const say = (verdict: Label) => JSON.stringify({ critique: "…", verdict });
const script = (...verdicts: Label[]) => verdicts.map(say);
const V1_DEV = [...script("fail", "fail", "pass", "pass", "fail", "pass", "pass"), "我覺得這則回覆很好！"];
const V2_DEV = script("fail", "pass", "fail", "pass", "fail", "pass", "fail", "pass");
const V2_TEST = script("fail", "pass", "fail", "pass", "pass", "pass", "fail", "pass");

export async function demo() {
  const llm = fakeLlm(...V2_TEST);
  return {
    v1Dev: await align(fakeLlm(...V1_DEV), PROMPT_V1, DEV),
    v2Dev: await align(fakeLlm(...V2_DEV), PROMPT_V2, DEV),
    v2Test: await align(llm, PROMPT_V2, TEST), // 定稿之後才跑，而且只跑一次
    lazy: alwaysPass(Array.from({ length: 100 }, (_, i) => (i < 5 ? "fail" : "pass"))),
    requests: llm.requests,
  };
}

export function print(name: string, a: Alignment, examples: Example[]) {
  console.log(`\n${name}`);
  console.log("              judge：pass   judge：fail");
  console.log(`  真人：pass       ${a.bothPass}             ${a.falseAlarm.length}（誤攔截）`);
  console.log(`  真人：fail       ${a.missed.length}（誤放行）     ${a.bothFail}`);
  for (const [kind, ids] of [["誤放行", a.missed], ["誤攔截", a.falseAlarm], ["無效回應", a.invalid]] as const) {
    for (const id of ids) {
      const e = examples.find((x) => x.id === id)!;
      console.log(`  ${kind} ${id}｜客人：${e.customer}｜客服：${e.reply}｜真人的評語：${e.critique}`);
    }
  }
}

if (import.meta.main) {
  const { v1Dev, v2Dev, v2Test, lazy } = await demo();
  print("v1，dev", v1Dev, DEV);
  print("v2，dev", v2Dev, DEV);
  print("v2，test（只跑一次）", v2Test, TEST);
  console.log(`\n永遠說 pass 的 judge：${lazy.total} 筆裡有 ${lazy.agree} 筆和真人一致，但 ${lazy.failures} 筆失敗只抓到 ${lazy.caught} 筆`);
}
