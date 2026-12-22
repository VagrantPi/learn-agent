# 從零學會 Building Effective Agents

以 Anthropic 的〈[Building effective agents](https://www.anthropic.com/research/building-effective-agents)〉為主線的繁體中文互動課程。每課有觀念、練習，從第 2 課起有可執行的 TypeScript。

## 怎麼上課

線上閱讀：<https://vagrantpi.github.io/learn-agent/>

1. 想在本機看，下載這個 repo，用瀏覽器打開 `index.html`，左側目錄可以切換到任何一課
2. 安裝程式（需要 Node.js 24.2 以上）：`cd code && npm install`
3. 做練習，以第 2 課為例：改 `code/02-augmented-llm/exercise.ts`，然後在 `code/` 執行 `node --test 02-augmented-llm/exercise.test.ts`

練習使用照劇本回覆的假模型，不需要 API key，也不花錢。要呼叫真的模型時才需要憑證，執行 `node 02-augmented-llm/main.ts` 會產生費用。

## 課程

1. [workflow 還是 agent](lessons/0001-workflow-vs-agent.html)
2. [augmented LLM](lessons/0002-augmented-llm.html)
3. [Prompt chaining](lessons/0003-prompt-chaining.html)
4. [Routing](lessons/0004-routing.html)
5. [Parallelization](lessons/0005-parallelization.html)
6. [Orchestrator-workers](lessons/0006-orchestrator-workers.html)
7. [Evaluator-optimizer](lessons/0007-evaluator-optimizer.html)
8. [agent 迴圈](lessons/0008-agent-loop.html)
9. [工具設計](lessons/0009-tool-design.html)
10. [客服 agent 作品](lessons/0010-support-agent.html)

複習用：[Pattern 速查表](reference/patterns.html)、[術語表](reference/glossary.html)

## 驗證範圍

自動測試全部使用假模型，只證明程式邏輯正確，尚未對真的 Claude API 執行過。要評估真的模型，在 `code/` 執行 `node 10-support-agent/eval.ts`，會產生費用。

## 圖片出處

`assets/img/` 的圖解來自上述原文，版權屬 Anthropic，僅供學習引用。
