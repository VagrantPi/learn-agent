# 從零學會 Building Effective Agents

以 Anthropic 的〈[Building effective agents](https://www.anthropic.com/research/building-effective-agents)〉為主線的繁體中文互動課程。每課有觀念、練習，從 M0-02 起有可執行的 TypeScript。Module 1 接續 M0-09、M0-10，以〈[Writing effective tools for agents — with agents](https://www.anthropic.com/research/writing-tools-for-agents)〉深入工具設計。

## 怎麼上課

線上閱讀：<https://vagrantpi.github.io/learn-agent/>

1. 想在本機看，下載這個 repo，用瀏覽器打開 `index.html`，左側目錄可以切換到任何一課
2. 安裝程式（需要 Node.js 24.2 以上）：`cd code && npm install`
3. 做練習，以 M0-02 為例：改 `code/00-foundations/02-augmented-llm/exercise.ts`，然後在 `code/` 執行 `node --test 00-foundations/02-augmented-llm/exercise.test.ts`

練習使用照劇本回覆的假模型，不需要 API key，也不花錢。要呼叫真的模型時才需要憑證，執行 `node 00-foundations/02-augmented-llm/main.ts` 會產生費用。

## 課程

### Module 0：Agent 基礎與工作流

- M0-01 [workflow 還是 agent](lessons/00-foundations/01-workflow-vs-agent.html)
- M0-02 [augmented LLM](lessons/00-foundations/02-augmented-llm.html)
- M0-03 [Prompt chaining](lessons/00-foundations/03-prompt-chaining.html)
- M0-04 [Routing](lessons/00-foundations/04-routing.html)
- M0-05 [Parallelization](lessons/00-foundations/05-parallelization.html)
- M0-06 [Orchestrator-workers](lessons/00-foundations/06-orchestrator-workers.html)
- M0-07 [Evaluator-optimizer](lessons/00-foundations/07-evaluator-optimizer.html)
- M0-08 [agent 迴圈](lessons/00-foundations/08-agent-loop.html)
- M0-09 [工具設計](lessons/00-foundations/09-tool-design.html)
- M0-10 [客服 agent 作品](lessons/00-foundations/10-support-agent.html)

### Module 1：Tool 設計、Context 與 MCP

單元 1A 的來源是〈Writing effective tools for agents — with agents〉（Anthropic，2025-09-11）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M1-01 [工具的範圍與命名](lessons/01-tool-context-mcp/01-tool-naming-and-scoping.html) | `code/01-tool-context-mcp/01-tool-naming-and-scoping/` | Choosing the right tools、Namespacing |
| M1-02 [工具回傳設計](lessons/01-tool-context-mcp/02-tool-response-design.html) | `code/01-tool-context-mcp/02-tool-response-design/` | Returning meaningful context、Token efficiency |
| M1-03 [用 eval 改進工具](lessons/01-tool-context-mcp/03-eval-driven-tool-iteration.html) | `code/01-tool-context-mcp/03-eval-driven-tool-iteration/` | Running an evaluation、Collaborating with agents |

### Roadmap

- 單元 1B（尚未開始）：[Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)（Anthropic，2025-09-29）
- 單元 1C：MCP（尚未開始，來源待定）

複習用：[Pattern 速查表](reference/patterns.html)、[術語表](reference/glossary.html)

## 目錄結構

課程與程式都分成「模組／課」兩層，編號在模組內各自從 01 開始，例如 `M1-01`：

```
assets/curriculum.js          課程結構的唯一資料來源
lessons/<模組>/<課號>-<名稱>.html
code/<模組>/<課號>-<名稱>/      該課的範例、練習與測試
code/shared/                  各課共用的程式
reference/                    術語表與速查表
```

新增一課：

1. 新增 `lessons/<模組>/<課號>-<名稱>.html`。可以複製同模組的一課來改，`<html>` 的 `data-root="../.."` 要保留
2. 有練習的話，新增 `code/<模組>/<課號>-<名稱>/`，測試指令會自動包含它
3. 在 `assets/curriculum.js` 加一筆，首頁、側欄、麵包屑與上下課就會一起更新
4. 在這份 README 的課程清單加一行

學習進度只存在瀏覽器的 `localStorage`，以課號記錄，所以已上線的課不要重新編號。

## 驗證範圍

自動測試全部使用假模型，只證明程式邏輯正確，尚未對真的 Claude API 執行過。要評估真的模型，在 `code/` 執行 `node 00-foundations/10-support-agent/eval.ts`，會產生費用。

M1-01、M1-03 用規則模型（`code/shared/rule-model.ts`）比較工具改版前後的差別。它會讀工具規格與回傳內容，結果固定，用來驗證評估流程。課文裡的通過率與 token 都是它的結果，token 是近似值，不代表 Claude 的實際表現。

在 `code/` 執行全部測試：`npm run typecheck && npm test && npm run test:solutions`

## 圖片出處

`assets/img/` 的 PNG 圖解來自〈Building effective agents〉，版權屬 Anthropic，僅供學習引用。SVG 圖解為自行繪製。
