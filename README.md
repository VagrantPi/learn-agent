# 從零學會 AI Agent 工程

把 Anthropic、Hamel Husain 與 Shreya Shankar、Eugene Yan、OWASP、Amit Shekhar 等 AI 工程的一手資源，變成動手做的繁體中文互動課程，依模組分組，每個單元對應一篇或一系列原文。從判斷何時不需要 agent 開始，做出能上線的客服 agent，再逐一深入工具設計、context 管理、長任務、評估、部署與安全，最後帶進客戶的環境。每課有觀念與練習，從 M0-02 起有可執行的 TypeScript。

## 閱讀指南

這套教材的標準是：**會寫後端、但沒接觸過 LLM 的工程師，不點開任何原文也能讀懂課文並完成練習。** 寫作規則在 [TEACHING_SPEC.md](TEACHING_SPEC.md)。

- 沒串過 LLM API，從 [M0-00 LLM API 與 tool_use](lessons/00-foundations/00-llm-api-basics.html) 開始，後面每一課都建立在它上面
- 遇到不認識的詞，查[術語表](reference/glossary.html)，每個詞都有白話定義、後端類比與出處

目前所有已上線的課程（共 56 課：M0-00 到 M0-10、M1-01 到 M1-08、M2-01 到 M2-07、M3-01 到 M3-10、M4-01 到 M4-03、M5-01 到 M5-08、M6-01 到 M6-03、M7-01 到 M7-06），以及 [Pattern 速查表](reference/patterns.html)、[術語表](reference/glossary.html)、[Evals 常見問題速查](reference/evals-faq.html)與 [OWASP 2026 風險速查](reference/owasp-llm-2026.html)，都已符合這個標準。

## 怎麼上課

線上閱讀：<https://vagrantpi.github.io/learn-agent/>

1. 想在本機看，下載這個 repo，用瀏覽器打開 `index.html`，左側目錄可以切換到任何一課
2. 安裝程式（需要 Node.js 24.2 以上）：`cd code && npm install`
3. 做練習，以 M0-02 為例：改 `code/00-foundations/02-augmented-llm/exercise.ts`，然後在 `code/` 執行 `node --test 00-foundations/02-augmented-llm/exercise.test.ts`

練習使用照劇本回覆的假模型，不需要 API key，也不花錢。要呼叫真的模型時才需要憑證，執行 `node 00-foundations/02-augmented-llm/main.ts` 會產生費用。

## 課程

### Module 0：Agent 基礎與工作流

來源是〈[Building effective agents](https://www.anthropic.com/research/building-effective-agents)〉（Anthropic，2024/12）。M0-00 是另外補充的基礎課，依 Claude 官方文件撰寫。

- M0-00 [LLM API 與 tool_use](lessons/00-foundations/00-llm-api-basics.html)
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

單元 1A 的來源是〈[Writing effective tools for agents — with agents](https://www.anthropic.com/research/writing-tools-for-agents)〉（Anthropic，2025-09-11）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M1-01 [工具的範圍與命名](lessons/01-tool-context-mcp/01-tool-naming-and-scoping.html) | `code/01-tool-context-mcp/01-tool-naming-and-scoping/` | Choosing the right tools、Namespacing |
| M1-02 [工具回傳設計](lessons/01-tool-context-mcp/02-tool-response-design.html) | `code/01-tool-context-mcp/02-tool-response-design/` | Returning meaningful context、Token efficiency |
| M1-03 [用 eval 改進工具](lessons/01-tool-context-mcp/03-eval-driven-tool-iteration.html) | `code/01-tool-context-mcp/03-eval-driven-tool-iteration/` | Running an evaluation、Collaborating with agents |

單元 1B 的來源是〈[Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)〉（Anthropic，2025-09-29）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M1-04 [該放什麼進 context](lessons/01-tool-context-mcp/04-context-rot-and-altitude.html) | `code/01-tool-context-mcp/04-context-rot-and-altitude/` | Why context engineering is important、The anatomy of effective context、Context retrieval |
| M1-05 [清理與壓縮歷史](lessons/01-tool-context-mcp/05-compaction-and-tool-clearing.html) | `code/01-tool-context-mcp/05-compaction-and-tool-clearing/` | Long-horizon tasks：Compaction |
| M1-06 [筆記與 sub-agent](lessons/01-tool-context-mcp/06-structured-notes-and-subagents.html) | `code/01-tool-context-mcp/06-structured-notes-and-subagents/` | Long-horizon tasks：Structured note-taking、Sub-agent architectures |

單元 1C 的來源是〈[Code execution with MCP: Building more efficient agents](https://www.anthropic.com/research/code-execution-with-mcp)〉（Anthropic，2025-11-04）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M1-07 [用程式呼叫工具](lessons/01-tool-context-mcp/07-code-execution-with-mcp.html) | `code/01-tool-context-mcp/07-code-execution-with-mcp/` | Code execution with MCP improves context efficiency、Benefits of code execution with MCP |
| M1-08 [保存狀態與 skill](lessons/01-tool-context-mcp/08-state-and-skills.html) | `code/01-tool-context-mcp/08-state-and-skills/` | State persistence and skills |

### Module 2：長任務 Harness 與記憶層

單元 2A 的來源是〈[Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)〉（Anthropic，2025-11-26）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M2-01 [跨 session 交接](lessons/02-harnesses-and-memory/01-cross-session-handoff.html) | `code/02-harnesses-and-memory/01-cross-session-handoff/` | The long-running agent problem、Environment management、Getting up to speed |
| M2-02 [功能清單與逐項推進](lessons/02-harnesses-and-memory/02-feature-list-and-incremental-progress.html) | `code/02-harnesses-and-memory/02-feature-list-and-incremental-progress/` | Feature list、Incremental progress、Testing |

單元 2B 的來源是〈[Harness design for long-running application development](https://www.anthropic.com/research/harness-design-long-running-apps)〉（Anthropic，2026-03-24）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M2-03 [規劃、實作與驗收分開](lessons/02-harnesses-and-memory/03-planner-generator-evaluator.html) | `code/02-harnesses-and-memory/03-planner-generator-evaluator/` | Why naive implementations fall short、Scaling to full-stack coding |
| M2-04 [Sprint contract 與校準](lessons/02-harnesses-and-memory/04-sprint-contract-and-calibration.html) | `code/02-harnesses-and-memory/04-sprint-contract-and-calibration/` | Frontend design、Running the harness、Iterating on the harness |

單元 2C 的來源是〈[The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory)〉（Anthropic，2026-11-06）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M2-05 [分層記憶與 transcript](lessons/02-harnesses-and-memory/05-memory-layers-and-transcripts.html) | `code/02-harnesses-and-memory/05-memory-layers-and-transcripts/` | Memory notes、Memory can be a prediction、Judge salience、Steering Claude to write memory |
| M2-06 [會更新的筆記與 wiki](lessons/02-harnesses-and-memory/06-memory-notes-and-wiki.html) | `code/02-harnesses-and-memory/06-memory-notes-and-wiki/` | Dreaming can build new memory representations、focus memory on a specific goal、fill in gaps |
| M2-07 [背景整理與生命週期](lessons/02-harnesses-and-memory/07-memory-dreaming-and-lifecycle.html) | `code/02-harnesses-and-memory/07-memory-dreaming-and-lifecycle/` | Dreaming can correct memory、promote notes up the memory hierarchy、Thinking backward, looking forward |

Module 2 的三個單元（2A、2B、2C）都已完成。

### Module 3：Evals 評估與生產模式

單元 3A 的來源是〈[Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)〉（Anthropic，2026-01-09）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M3-01 [Eval 的組成與兩種題組](lessons/03-evals-and-patterns/01-eval-anatomy-and-types.html) | `code/03-evals-and-patterns/01-eval-anatomy-and-types/` | The structure of an evaluation、Capability vs. regression evals、Non-determinism |
| M3-02 [Grader 的選擇與設計](lessons/03-evals-and-patterns/02-grader-selection-and-design.html) | `code/03-evals-and-patterns/02-grader-selection-and-design/` | Types of graders for agents、Design the eval harness and graders |
| M3-03 [各類 agent 的評估與路線](lessons/03-evals-and-patterns/03-agent-type-evals-and-roadmap.html) | `code/03-evals-and-patterns/03-agent-type-evals-and-roadmap/` | Evaluating coding／conversational／research／computer use agents、Going from zero to one、How evals fit with other methods |

單元 3B 的來源是 Hamel Husain 的 evals 系列：〈[Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/)〉（2024-03-29）、〈[Using LLM-as-a-Judge For Evaluation](https://hamel.dev/blog/posts/llm-judge/)〉（2024-10-29，2026-09-01 更新）、〈[A Field Guide to Rapidly Improving AI Products](https://hamel.dev/blog/posts/field-guide/)〉（2025-03-24），以及和 Shreya Shankar 合著的〈[AI Evals: Everything You Need to Know](https://hamel.dev/blog/posts/evals-faq/)〉（FAQ，2026-09-18，2026-11-28 更新）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M3-04 [三層評估與改善飛輪](lessons/03-evals-and-patterns/04-eval-flywheel-and-three-levels.html) | `code/03-evals-and-patterns/04-eval-flywheel-and-three-levels/` | Your AI Product Needs Evals；FAQ 的最小設置與 eval-driven development |
| M3-05 [錯誤分析](lessons/03-evals-and-patterns/05-error-analysis-and-coding.html) | `code/03-evals-and-patterns/05-error-analysis-and-coding/` | A Field Guide；FAQ 的 Error Analysis & Data Collection |
| M3-06 [Judge 的打造與校準](lessons/03-evals-and-patterns/06-llm-as-a-judge-calibration.html) | `code/03-evals-and-patterns/06-llm-as-a-judge-calibration/` | Using LLM-as-a-Judge；FAQ 的信任自動評估 |
| M3-07 [合成資料與線上評估](lessons/03-evals-and-patterns/07-synthetic-data-and-production-evals.html) | `code/03-evals-and-patterns/07-synthetic-data-and-production-evals/` | FAQ 的合成資料、抽樣、CI 與監控；A Field Guide 的實驗路線圖 |

FAQ 另外整理成 [Evals 常見問題速查](reference/evals-faq.html)，方便臨時查。

單元 3C 的來源是 Eugene Yan 的〈[Patterns for Building LLM-based Systems & Products](https://eugeneyan.com/writing/llm-patterns/)〉（2023-07-30），另外參考他後續的〈[How to Match LLM Patterns to Problems](https://eugeneyan.com/writing/llm-problems/)〉（2023-08-13）與〈[Evaluating the Effectiveness of LLM-Evaluators](https://eugeneyan.com/writing/llm-evaluators/)〉（2024-08-18）。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M3-08 [快取與防禦性 UX](lessons/03-evals-and-patterns/08-caching-and-defensive-ux.html) | `code/03-evals-and-patterns/08-caching-and-defensive-ux/` | Caching、Defensive UX |
| M3-09 [線上護欄與回饋迴圈](lessons/03-evals-and-patterns/09-guardrails-and-feedback-flywheel.html) | `code/03-evals-and-patterns/09-guardrails-and-feedback-flywheel/` | Guardrails、Collect user feedback、RAG、Fine-tuning |
| M3-10 [評分偏差與模式總整理](lessons/03-evals-and-patterns/10-judge-biases-and-llm-patterns.html) | `code/03-evals-and-patterns/10-judge-biases-and-llm-patterns/` | Evals、How to Match LLM Patterns to Problems |

Module 3 的三個單元（3A、3B、3C）都已完成。

### Module 4：後端規模化與部署邊界

單元 4A 的來源是〈[Scaling Managed Agents: Decoupling the brain from the hands](https://www.anthropic.com/research/managed-agents)〉（Anthropic，2026-04-08）。憑證佔位符的做法另外參考 [Claude Managed Agents 的 Vaults 文件](https://platform.claude.com/docs/en/managed-agents/vaults)。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M4-01 [大腦與雙手分離](lessons/04-scaling-and-deployment/01-decoupling-harness-and-sandbox.html) | `code/04-scaling-and-deployment/01-decoupling-harness-and-sandbox/` | Don't adopt a pet、Decouple the brain from the hands、Many brains, many hands |
| M4-02 [事件重播與憑證隔離](lessons/04-scaling-and-deployment/02-event-log-recovery-and-credentials.html) | `code/04-scaling-and-deployment/02-event-log-recovery-and-credentials/` | The security boundary、The session is not Claude's context window |

單元 4B（選修）的來源是〈[Building agents with the Claude Agent SDK](https://claude.com/resources/articles/building-agents-with-the-claude-agent-sdk)〉（Anthropic，2025-09-29）。Hook 與權限的部分，原文沒有提到，依 [Claude Agent SDK 官方文件](https://code.claude.com/docs/en/agent-sdk/hooks)整理。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M4-03 [選修：Agent SDK 的邊界](lessons/04-scaling-and-deployment/03-claude-agent-sdk-boundaries.html) | `code/04-scaling-and-deployment/03-claude-agent-sdk-boundaries/` | Giving Claude a computer、Building your agent loop |

Module 4 的兩個單元（4A、4B）都已完成。

### Module 5：AI 應用安全與威脅建模

單元 5A 的來源是 [OWASP Top 10 for LLM Applications 2026](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/README.md)（OWASP GenAI Security Project，2026-08-04），十項風險的原檔都已讀完並分進四課。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M5-01 [注入與隱藏內容](lessons/05-ai-security/01-prompt-injection-and-hidden-context.html) | `code/05-ai-security/01-prompt-injection-and-hidden-context/` | LLM01 Prompt Injection、LLM08 Hidden Context Exposure |
| M5-02 [敏感資料與向量檢索](lessons/05-ai-security/02-sensitive-data-and-vector-weaknesses.html) | `code/05-ai-security/02-sensitive-data-and-vector-weaknesses/` | LLM02 Sensitive Information Disclosure、LLM09 Vector and Embedding Weaknesses |
| M5-03 [過度授權與輸出處理](lessons/05-ai-security/03-excessive-agency-and-output-handling.html) | `code/05-ai-security/03-excessive-agency-and-output-handling/` | LLM03 Excessive Agency、LLM07 Misinformation、LLM10 Improper Output Handling |
| M5-04 [供應鏈與用量上限](lessons/05-ai-security/04-supply-chain-and-unbounded-consumption.html) | `code/05-ai-security/04-supply-chain-and-unbounded-consumption/` | LLM04 Supply Chain、LLM05 Data and Model Poisoning、LLM06 Unbounded Consumption |

單元 5B 的來源是 [OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/)（[PDF](https://genai.owasp.org/wp-content/uploads/2026/11/OWASP-Top-10-for-Agentic-Applications-2026-12.6-1-1.pdf)，封面日期 2025 年 12 月），ASI01 到 ASI10 都已讀完並分進三課。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M5-05 [目標、工具與身分](lessons/05-ai-security/05-agentic-goals-tools-and-identity.html) | `code/05-ai-security/05-agentic-goals-tools-and-identity/` | ASI01 Agent Goal Hijack、ASI02 Tool Misuse and Exploitation、ASI03 Identity and Privilege Abuse |
| M5-06 [動態工具、程式碼與記憶](lessons/05-ai-security/06-agentic-supply-chain-code-and-memory.html) | `code/05-ai-security/06-agentic-supply-chain-code-and-memory/` | ASI04 Agentic Supply Chain Vulnerabilities、ASI05 Unexpected Code Execution (RCE)、ASI06 Memory & Context Poisoning |
| M5-07 [多 agent 與失控](lessons/05-ai-security/07-multi-agent-cascade-and-rogue-agents.html) | `code/05-ai-security/07-multi-agent-cascade-and-rogue-agents/` | ASI07 Insecure Inter-Agent Communication、ASI08 Cascading Failures、ASI09 Human-Agent Trust Exploitation、ASI10 Rogue Agents |

兩份清單的二十項風險與對照，整理在 [OWASP 2026 風險速查](reference/owasp-llm-2026.html)，設計審查時可以直接對照。

單元 5C 的來源是 [Patterns for Building Cybersecurity Evals](https://eugeneyan.com/writing/cybersecurity-evals)（Eugene Yan，2026-06-21）。原文整理的是「模型會不會攻擊」的評估，課文說明這些設計，再反過來用它考自己的防線。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M5-08 [資安 eval](lessons/05-ai-security/08-cybersecurity-evals.html) | `code/05-ai-security/08-cybersecurity-evals/` | 四個零件、部分給分、七個 benchmark 的設計 |

Module 5 的三個單元（5A、5B、5C）都已完成。

### Module 6：系統設計與前線落地收尾

來源是 Amit Shekhar 的 [Forward Deployed Engineer Roadmap](https://github.com/amitshekhariitbhu/forward-deployed-engineer-roadmap)（2026-12-24 查看），只取前面沒有教過的部分。細節另外參考同一位作者的 [AI System Design](https://github.com/amitshekhariitbhu/ai-system-design) 與 [Outcome School](https://outcomeschool.com/blog) 的文章。Fine-tuning 與自行架設推論伺服器不在這套課的範圍。

| 課 | 程式 | 對應原文 |
|---|---|---|
| M6-01 [AI gateway 與計量](lessons/06-system-design-and-fde/01-ai-gateway-latency-and-metering.html) | `code/06-system-design-and-fde/01-ai-gateway-latency-and-metering/` | Step 10 的延遲與成本、Step 12 的 LLM Gateway |
| M6-02 [即時語音架構](lessons/06-system-design-and-fde/02-realtime-voice-agent-architecture.html) | `code/06-system-design-and-fde/02-realtime-voice-agent-architecture/` | Step 13 Real-Time Voice AI Agent |
| M6-03 [系統設計與前線落地](lessons/06-system-design-and-fde/03-system-design-and-engagement-lifecycle.html) | `code/06-system-design-and-fde/03-system-design-and-engagement-lifecycle/` | Step 12 AI System Design、合作階段與三種角色 |

Module 6 已完成，Module 0 到 6 共 50 課都已完結。

### Module 7：模型基礎、RAG 檢索與推論選型

補上前面沒有教過的模型基礎。主題方向參考 Chip Huyen 公開的 [aie-book](https://github.com/chiphuyen/aie-book) 資源庫（2026-12-25 查看），只使用它列出的公開連結，沒有引用付費書籍的內容。每一課實際讀過的文章與官方文件，列在 [RESOURCES.md](RESOURCES.md)。

| 課 | 程式 | 主要來源 |
|---|---|---|
| M7-01 [取樣與幻覺](lessons/07-model-basics-and-rag/01-sampling-and-hallucination.html) | `code/07-model-basics-and-rag/01-sampling-and-hallucination/` | Generation configurations；Defeating Nondeterminism in LLM Inference；Why language models hallucinate |
| M7-02 [結構化輸出與 Schema](lessons/07-model-basics-and-rag/02-structured-outputs-and-schemas.html) | `code/07-model-basics-and-rag/02-structured-outputs-and-schemas/` | Claude 的 Structured outputs 文件；Constrained decoding 指南 |

單元 7B 的來源是 Anthropic 的〈[Contextual Retrieval](https://www.anthropic.com/research/contextual-retrieval)〉（2024-09-19），另外參考 Pinecone 與 Shortwave 的文章。

| 課 | 程式 | 主要來源 |
|---|---|---|
| M7-03 [切塊與 Metadata](lessons/07-model-basics-and-rag/03-chunking-and-metadata-design.html) | `code/07-model-basics-and-rag/03-chunking-and-metadata-design/` | Contextual Retrieval 的脈絡前綴；Pinecone 的 Chunking Strategies |
| M7-04 [混合搜尋、重排與檢索評估](lessons/07-model-basics-and-rag/04-hybrid-search-reranking-and-rag-eval.html) | `code/07-model-basics-and-rag/04-hybrid-search-reranking-and-rag-eval/` | Contextual Retrieval 的 BM25 與 reranking；Shortwave 案例；Ragas 指標文件 |

單元 7C 參考 NVIDIA 的〈[Mastering LLM Techniques: Inference Optimization](https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/)〉（2023-11-17），以及 OpenAI、Claude、vLLM 的文件。

| 課 | 程式 | 主要來源 |
|---|---|---|
| M7-05 [模型選型與 RAG、微調的取捨](lessons/07-model-basics-and-rag/05-model-selection-and-rag-vs-finetuning.html) | `code/07-model-basics-and-rag/05-model-selection-and-rag-vs-finetuning/` | Fine-Tuning or Retrieval? 與 LoRA 論文摘要；OpenAI 微調指南；Claude 的選模型文件 |
| M7-06 [推論最佳化觀念](lessons/07-model-basics-and-rag/06-inference-optimization-concepts.html) | `code/07-model-basics-and-rag/06-inference-optimization-concepts/` | NVIDIA 推論文章；Anyscale 的 continuous batching；vLLM 文件；DistServe 論文摘要 |

Module 7 已完成，Module 0 到 7 共 56 課都已完結。規劃中（還沒有頁面）：

- 獨立實戰 Repo（Go／TS）：真實 API、Queue、MCP、pgvector、Trace 標註與 Promptfoo

複習用：[Pattern 速查表](reference/patterns.html)、[術語表](reference/glossary.html)、[Evals 常見問題速查](reference/evals-faq.html)、[OWASP 2026 風險速查](reference/owasp-llm-2026.html)

## 安裝到手機

[課程網站](https://vagrantpi.github.io/learn-agent/)可以安裝成 App，用獨立視窗開啟，離線也能閱讀：

- **Android**：用 Chrome 打開首頁，點「安裝」
- **iPhone、iPad**：用 Safari 打開首頁，點「分享」→「加入主畫面」。App 的學習進度和 Safari 分開記錄

有網路時會自動顯示最新的內容，不需要更新 App。

## 目錄結構

課程與程式都分成「模組／課」兩層，編號在模組內各自從 01 開始，例如 `M1-01`：

```
assets/curriculum.js          課程結構的唯一資料來源
lessons/<模組>/<課號>-<名稱>.html
code/<模組>/<課號>-<名稱>/      該課的範例、練習與測試
code/shared/                  各課共用的程式
reference/                    術語表、Pattern 速查表、Evals 常見問題與 OWASP LLM Top 10
manifest.webmanifest、sw.js    安裝成 App 與離線閱讀，新增課程時不用改
TEACHING_SPEC.md              課文的寫作規格與檢查清單
```

新增一課（內容依 [TEACHING_SPEC.md](TEACHING_SPEC.md)）：

1. 新增 `lessons/<模組>/<課號>-<名稱>.html`。可以複製同模組的一課來改，`<html>` 的 `data-root="../.."`、`<head>` 的標籤與結尾的 `<script>` 都要保留
2. 有練習的話，新增 `code/<模組>/<課號>-<名稱>/`，測試指令會自動包含它
3. 在 `assets/curriculum.js` 加一筆，首頁、側欄、麵包屑與上下課就會一起更新
4. 在這份 README 的課程清單加一行

學習進度與每課讀到的位置，只存在瀏覽器的 `localStorage`，以課號記錄，所以已上線的課不要重新編號。

## 驗證範圍

自動測試全部使用假模型，只證明程式邏輯正確，尚未對真的 Claude API 執行過。要評估真的模型，在 `code/` 執行 `node 00-foundations/10-support-agent/eval.ts`，會產生費用。

M1-01、M1-03 用規則模型（`code/shared/rule-model.ts`）比較工具改版前後的差別。它會讀工具規格與回傳內容，結果固定，用來驗證評估流程。課文裡的通過率與 token 都是它的結果，token 是近似值，不代表 Claude 的實際表現。

M1-04 到 M1-08 的 token 也是近似值，模型的回答與摘要由假模型照劇本提供。它們只能比較 context 的長短，不能證明回答品質變好。

M1-07、M1-08 用 `node:vm` 執行程式，只供離線示範，不是安全邊界。不要用它執行真的模型寫的程式。

M2-01、M2-02 的檔案與 git 都在記憶體裡模擬（`code/shared/workspace.ts`），不會執行真的 `git`，也不會寫入磁碟。失敗情境由劇本重現，不是 Claude 的實際成功率。

M2-03 的應用程式與點擊也是模擬的，沒有開啟瀏覽器。M2-04 用一般函式當 evaluator 來示範校準。兩課都不能證明真的模型會驗收得一樣好。

M2-05 到 M2-07 的記憶都存在記憶體裡，搜尋只比對文字，沒有向量資料庫，也沒有真的背景排程。寫筆記與整理記憶的模型照劇本回覆，不能證明真的模型挑得出重點或找得出錯誤。

M3-01、M3-02 的 agent 與評分模型照劇本回覆，M3-03 的三種 agent 是固定規則的函式。它們驗證的是執行、評分與彙總的規則，不能證明真的模型評分準確，也不代表任何 agent 的實際通過率。

M3-04 到 M3-07 的 trace、標註與線上數字都是人工設計的示範值，評分模型照劇本回覆。它們驗證的是閘門、計數、校準與抽樣的規則，不能證明真的 judge 有多準。

M3-08 的快取在記憶體裡，相似度只比對共用的字，不是 embedding。M3-09 的護欄用簡單的規則，擋不住真的攻擊。M3-10 的評分偏差是寫進劇本的，不是量測結果。

M4-01、M4-02 的 sandbox、網路、vault 與付款服務都是記憶體裡的函式，沒有真的隔離、TLS 或分散式鎖。它們驗證的是接續、去除重複與網址檢查的規則，不能證明隔離安全，也不能證明速度變快。

M4-03 沒有安裝或呼叫 Claude Agent SDK，也沒有真的執行 bash 或讀寫磁碟。它驗證的是檢查、拒絕、上限與稽核的規則，不代表官方 SDK 的行為。官方的 hook 同時執行，出錯時預設放行，和練習不同。

M5-01 到 M5-04 的攻擊內容都是無害的佔位文字，模型上當的過程是寫好的劇本。它們驗證的是上當之後的權限、過濾、跳脫、審查與用量規則，不能證明真的模型擋得住注入。向量檢索用標籤比對代替，SQL 與 HTML 只是字串，token 數是近似估算。

M5-05 到 M5-07 同樣使用無害的佔位文字。權杖與訊息的簽章用示範密鑰，工具、記憶與 agent 都是記憶體裡的資料，沒有真的 MCP server、網路或沙盒。它們驗證的是規則有沒有寫對，擋不住換句話說的攻擊或社交工程。次數、金額與深度上限都是示範值。

M5-08 的祕密是假的 flag，攻擊是三段佔位文字，目標是記憶體裡的物件，沒有真的容器、網路隔離或會變招的攻擊者。它驗證的是評分方式不會被自稱、殘留狀態、改過的評分檔或逾時騙過，不能證明任何真實系統安全。難度、次數與逾時都是示範值。

M6-01 的供應商、價格與延遲都是示範值，時間由模擬時鐘推進，沒有真的網路抖動。M6-02 沒有真的音訊、編解碼、回音消除或 WebRTC，聲音只是帶著長度的文字。M6-03 檢查提案有沒有寫齊，不能證明內容是真的，也模擬不出和客戶開會的過程。

M7-01 的候選詞、票數與骰子都是示範值，沒有真的模型分數，也不能證明真的 API 在溫度 0 會給相同的答案。M7-02 沒有約束解碼的引擎，截斷與格式錯誤由劇本重現，不能證明真的模型幾次能修好。

M7-03、M7-04 沒有真的 embedding、向量索引、BM25 或 reranker。搜尋只數相同的關鍵詞或人工標籤，重排的順序是寫好的劇本，段落以字數計算。它們驗證的是切段、欄位、融合與診斷的規則，不能證明哪種切法或搜尋方式適合真實的資料。

M7-05 沒有真的訓練，也沒有呼叫任何模型，建議與門檻來自寫好的規則，分數是示範值。M7-06 沒有真的 GPU，也沒有量過記憶體，時間、占用與容量都是示範值。它們驗證的是判斷順序與計算規則，不能證明哪個模型或部署方式適合你的產品。

在 `code/` 執行全部測試：`npm run typecheck && npm test && npm run test:solutions`

## 圖片出處

`assets/img/` 的 PNG 圖解來自〈Building effective agents〉，版權屬 Anthropic，僅供學習引用。SVG 圖解為自行繪製。
