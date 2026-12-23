# LLM agent 資源

## Knowledge

- [Building effective agents（Anthropic，2024/12）](https://www.anthropic.com/research/building-effective-agents)
  整套課程的主線。頁首註明工具生態已改變，所以用它學 pattern 與取捨，不用它查現行 API。
- [Cookbook: basic workflows（Anthropic）](https://platform.claude.com/cookbook/patterns-agents-basic-workflows)
  原文連結的範例實作。用於：M0-03 到 M0-05 對照程式碼。
- [Tool use 文件（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)
  工具呼叫的現行官方文件。用於：M0-02、M0-08 寫程式前查證。
- [Writing effective tools for agents — with agents（Anthropic，2025-09-11）](https://www.anthropic.com/research/writing-tools-for-agents)
  工具的撰寫、評估與改進。單元 1A 的主線。用於：M0-09 的補充，以及 M1-01 到 M1-03。
- [Cookbook: Tool evaluation（Anthropic，2025-09-10）](https://platform.claude.com/cookbook/tool-evaluation-tool-evaluation)
  上文連結的評估範例實作，用 Python 寫成。用於：M1-03 之後，用真的模型評估工具。
- [Define tools（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
  工具定義的現行官方建議。用於：M0-09、M1-01，查證命名與說明的寫法。
- [Demystifying evals for AI agents（Anthropic）](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)
  agent 評估的結構與起步路線。用於：M0-10。
- [AI Evals FAQ（Hamel Husain）](https://hamel.dev/blog/posts/evals-faq/)
  給工程師與 PM 的 evals 實務問答。用於：M0-10 的錯誤分析。
- [Claude API errors（Claude Platform Docs）](https://platform.claude.com/docs/en/api/errors)
  錯誤代碼與 SDK 的重試規則。用於：決定哪些失敗要自己處理。
- [OpenTelemetry with the Anthropic SDK（Claude Platform Docs）](https://platform.claude.com/docs/en/manage-claude/opentelemetry/sdk)
  把每次呼叫送到觀測平台。用於：M0-10 之後，把作品接上正式的觀測工具。
- [Pricing（Claude Platform Docs）](https://platform.claude.com/docs/en/about-claude/pricing)
  現行價格與快取費率。用於：估算每件案子的成本，每次估算前都重新查。
- [Effective context engineering for AI agents（Anthropic，2025-09-29）](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)
  如何挑選與管理放進 context 的內容。單元 1B 的主線。用於：M1-04 到 M1-06。
- [Context Rot（Chroma，2025-07-14）](https://www.trychroma.com/research/context-rot)
  上文引用的研究，測試 18 個模型在輸入變長時的表現。用於：M1-04，查證 context rot。
- [Context editing（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/context-editing)
  API 內建的工具結果清除，以及對 prompt cache 的影響。用於：M1-05。
- [Compaction（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/compaction)
  API 內建的壓縮，以及幾種做法的比較。用於：M1-05，正式上線前先看這份。
- [Memory tool（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool)
  由模型操作、由你的程式儲存的檔案式記憶。用於：M1-06。
- [How we built our multi-agent research system（Anthropic）](https://www.anthropic.com/research/multi-agent-research-system)
  多 agent 系統的實作經驗與 token 成本。用於：M1-06，判斷值不值得用 sub-agent。
- [Cookbook: Memory and context management（Anthropic）](https://platform.claude.com/cookbook/tool-use-memory-cookbook)
  原文結尾推薦的範例實作。用於：單元 1B 之後，用真的 API 試一次。
- [Code execution with MCP: Building more efficient agents（Anthropic，2025-11-04）](https://www.anthropic.com/research/code-execution-with-mcp)
  讓 agent 寫程式呼叫 MCP 工具，中間結果留在執行環境裡。單元 1C 的主線。用於：M1-07、M1-08。
- [Programmatic tool calling（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling)
  由 Anthropic 代管容器的現行做法。用於：M1-07，正式使用前先看這份。
- [Making Claude Code safer with sandboxing（Anthropic）](https://www.anthropic.com/research/claude-code-sandboxing)
  檔案與網路隔離的實作經驗。用於：M1-07，評估自建 sandbox 的成本。
- [Agent Skills（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview)
  Skill 的格式、三層載入與安全提醒。用於：M1-08。

## Roadmap

還沒整合進課程的來源：

- Module 2：長任務 Harness 與記憶層

## Wisdom (Communities)

- [Claude 官方 Discord](https://www.anthropic.com/discord)
  用於：問實作問題、看別人正在做什麼。
- [Latent Space 社群](https://www.latent.space/p/community)
  AI engineer 社群，Discord 有職缺頻道。用於：了解業界實務與職缺要求。

## Gaps

- Module 2（長任務 Harness 與記憶層）還沒選定主要來源
- 還沒找台灣本地的 AI Product Backend 社群與實際職缺要求
