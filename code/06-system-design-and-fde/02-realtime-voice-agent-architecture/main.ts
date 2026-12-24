import type Anthropic from "@anthropic-ai/sdk";
import { fakeLlm } from "../../shared/fake.ts";
import { textOf } from "../../shared/llm.ts";

// Cascaded 語音 agent：使用者插話之後，舊的聲音還在路上。
// 沒有真的音訊、麥克風或網路。「聲音」是文字加上長度，時間是算出來的毫秒數，都是示範值。

export const TIMING = { turnDetection: 200, stt: 100, llmFirstSentence: 250, llmPerSentence: 100, ttsPerSentence: 250, network: 50, speechPerChar: 200 };

/** 一段送到播放器的聲音。generationId 說明它屬於哪一次回覆。 */
export type Chunk = { at: number; generationId: number; text: string; ms: number };

/** 依句尾切開。文字一有完整的句子就能先送去 TTS，不必等全部寫完。 */
export const splitSentences = (text: string): string[] => text.match(/[^。？！]+[。？！]?/g) ?? [];

/** 把一次回覆排成聲音片段。speechEnd 是使用者說完話的時間。 */
export function schedule(reply: string, generationId: number, speechEnd: number): Chunk[] {
  const thinking = speechEnd + TIMING.turnDetection + TIMING.stt;
  let ttsFree = 0;
  return splitSentences(reply).map((text, i) => {
    const written = thinking + TIMING.llmFirstSentence + i * TIMING.llmPerSentence;
    ttsFree = Math.max(written, ttsFree) + TIMING.ttsPerSentence;
    return { at: ttsFree + TIMING.network, generationId, text, ms: text.length * TIMING.speechPerChar };
  });
}

export type Heard = { generationId: number; text: string; from: number; to: number };

/** 播放器。guarded 為 false 時只有停掉 LLM，已經送出去的聲音照樣播完。 */
export function play(chunks: Chunk[], bargeInAt: number, guarded: boolean): { heard: Heard[]; dropped: number } {
  let heard: Heard[] = [];
  let current = 1, free = 0, dropped = 0, interrupted = false;
  const bargeIn = () => {
    interrupted = true;
    current++; // 從現在起，1 號回覆的聲音都過期了
    if (!guarded) return;
    dropped += heard.filter((h) => h.from >= bargeInAt).length; // 排隊中、還沒播的
    heard = heard.filter((h) => h.from < bargeInAt).map((h) => {
      const to = Math.min(h.to, bargeInAt);
      return { ...h, to, text: h.text.slice(0, Math.ceil((to - h.from) / TIMING.speechPerChar)) }; // 只留真的播出來的字
    });
    free = bargeInAt;
  };
  for (const chunk of [...chunks].sort((a, b) => a.at - b.at)) {
    if (!interrupted && chunk.at >= bargeInAt) bargeIn();
    if (guarded && chunk.generationId !== current) { dropped++; continue; }
    const from = Math.max(chunk.at, free);
    free = from + chunk.ms;
    heard.push({ generationId: chunk.generationId, text: chunk.text, from, to: free });
  }
  if (!interrupted) bargeIn();
  return { heard, dropped };
}

/** 打斷時，正在執行的工具怎麼辦？查詢可以丟掉，已經送出的動作不行。 */
export const onInterrupted = (tool: { name: string; sideEffect: boolean }): string =>
  tool.sideEffect ? `${tool.name}：可能已經生效，等結果回來，寫進歷史，並告訴使用者` : `${tool.name}：取消，或忽略結果`;

const BARGE_IN = 1300, SECOND_SPEECH_END = 2300;

/** 一通電話：問訂單，聽到一半插話改問退貨。 */
export async function runCall(guarded: boolean) {
  const llm = fakeLlm("您的訂單明天送達。這次由黑貓配送。需要我改時間嗎？", "可以退貨。請在七天內申請。");
  const system = "你是電話客服。每句話都要短。";
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: "我的訂單到哪了？" }];
  const first = textOf(await llm({ system, messages }));

  const early = schedule(first, 1, 0);
  const said = play(early, BARGE_IN, guarded).heard.map((h) => h.text).join("");
  // 歷史要和使用者聽到的一樣。沒有防護時，後端以為整段都說完了
  messages.push({ role: "assistant", content: guarded ? `${said}（被打斷）` : first }, { role: "user", content: "等等，我想退貨。" });
  const second = textOf(await llm({ system, messages }));

  const { heard, dropped } = play([...early, ...schedule(second, 2, SECOND_SPEECH_END)], BARGE_IN, guarded);
  const old = heard.filter((h) => h.generationId === 1), reply = heard.filter((h) => h.generationId === 2);
  return {
    heard, dropped, requests: llm.requests,
    firstAudioMs: old[0]!.from, // 第一輪：從說完話到聽見聲音
    talkedOverMs: Math.max(0, old.at(-1)!.to - BARGE_IN), // 插話之後，舊的回覆又講了多久
    secondFirstAudioMs: reply[0]!.from - SECOND_SPEECH_END,
    secondTotalMs: reply.at(-1)!.to - SECOND_SPEECH_END,
  };
}

if (import.meta.main) {
  for (const [title, guarded] of [["只停掉 LLM", false], ["比對 generationId", true]] as const) {
    const call = await runCall(guarded);
    console.log(`${title}（使用者在 ${BARGE_IN} ms 插話，${SECOND_SPEECH_END} ms 說完）`);
    for (const h of call.heard) console.log(`  ${h.from}–${h.to} ms　第 ${h.generationId} 次回覆：${h.text}`);
    console.log(`  插話後又講了 ${call.talkedOverMs} ms，丟掉 ${call.dropped} 段`);
    console.log(`  首次出聲：第一輪 ${call.firstAudioMs} ms，第二輪 ${call.secondFirstAudioMs} ms；第二輪講完 ${call.secondTotalMs} ms\n`);
  }
  console.log("打斷時，工具正在執行：");
  for (const tool of [{ name: "查詢訂單", sideEffect: false }, { name: "取消訂單", sideEffect: true }]) console.log(`  ${onInterrupted(tool)}`);
}
