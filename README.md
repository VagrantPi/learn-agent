# 從零學會 Building Effective Agents

以 Anthropic 的〈[Building effective agents](https://www.anthropic.com/research/building-effective-agents)〉為主線的繁體中文互動課程。每課有觀念、練習，從第 2 課起有可執行的 TypeScript。

## 怎麼上課

1. 下載這個 repo，用瀏覽器打開 `lessons/0001-workflow-vs-agent.html`
2. 安裝程式（需要 Node.js 24.2 以上）：`cd code && npm install`
3. 做練習，以第 2 課為例：改 `code/02-augmented-llm/exercise.ts`，然後在 `code/` 執行 `node --test 02-augmented-llm/exercise.test.ts`

練習使用照劇本回覆的假模型，不需要 API key，也不花錢。要呼叫真的模型時才需要憑證，執行 `node 02-augmented-llm/main.ts` 會產生費用。

## 圖片出處

`assets/img/` 的圖解來自上述原文，版權屬 Anthropic，僅供學習引用。
