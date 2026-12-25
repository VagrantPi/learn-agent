# LLM agent 資源

## Knowledge

- [Building effective agents（Anthropic，2024/12）](https://www.anthropic.com/research/building-effective-agents)
  整套課程的主線。頁首註明工具生態已改變，所以用它學 pattern 與取捨，不用它查現行 API。
- [Cookbook: basic workflows（Anthropic）](https://platform.claude.com/cookbook/patterns-agents-basic-workflows)
  原文連結的範例實作。用於：M0-03 到 M0-05 對照程式碼。
- [Using the Messages API（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/working-with-messages)
  請求與回應的格式，以及多輪對話。用於：M0-00。
- [Handle tool calls（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls)
  `tool_use` 與 `tool_result` 的欄位、順序規則與錯誤處理。用於：M0-00、M0-02。
- [Stop reasons and fallback（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons)
  每一種 `stop_reason` 的意思與處理方式。用於：M0-00。
- [Context windows（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/context-windows)
  哪些內容會占用 context window，以及各模型的上限。用於：M0-00。
- [Token counting（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/token-counting)
  送出前先估算 token。用於：M0-00。
- [Tool use 文件（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)
  工具呼叫的現行官方文件。用於：M0-02、M0-08 寫程式前查證。
- [Writing effective tools for agents — with agents（Anthropic，2025-09-11）](https://www.anthropic.com/research/writing-tools-for-agents)
  工具的撰寫、評估與改進。單元 1A 的主線。用於：M0-09 的補充，以及 M1-01 到 M1-03。
- [Cookbook: Tool evaluation（Anthropic，2025-09-10）](https://platform.claude.com/cookbook/tool-evaluation-tool-evaluation)
  上文連結的評估範例實作，用 Python 寫成。用於：M1-03 之後，用真的模型評估工具。
- [Define tools（Claude Platform Docs）](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
  工具定義的現行官方建議。用於：M0-09、M1-01，查證命名與說明的寫法。
- [Demystifying evals for AI agents（Anthropic，2026-01-09）](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)
  agent 評估的結構、grader 的選擇與起步路線。單元 3A 的主線。用於：M0-10，以及 M3-01 到 M3-03。
- [Your AI Product Needs Evals（Hamel Husain，2024-03-29）](https://hamel.dev/blog/posts/evals/)
  三層評估與改善循環。單元 3B 的主線之一。用於：M3-04。
- [Using LLM-as-a-Judge For Evaluation（Hamel Husain，2024-10-29，2026-09-01 更新）](https://hamel.dev/blog/posts/llm-judge/)
  和領域專家一起打造評分模型的步驟。單元 3B 的主線之一。用於：M3-06。
- [A Field Guide to Rapidly Improving AI Products（Hamel Husain，2025-03-24）](https://hamel.dev/blog/posts/field-guide/)
  錯誤分析的真實案例，以及用實驗規劃路線圖。單元 3B 的主線之一。用於：M3-05、M3-07。
- [AI Evals: Everything You Need to Know（Hamel Husain、Shreya Shankar，2026-09-18，2026-11-28 更新）](https://hamel.dev/blog/posts/evals-faq/)
  給工程師與 PM 的 evals 實務問答。單元 3B 的主線之一。用於：M0-10 的錯誤分析、M3-04 到 M3-07，以及 Evals 常見問題速查。
- [Patterns for Building LLM-based Systems & Products（Eugene Yan，2023-07-30）](https://eugeneyan.com/writing/llm-patterns/)
  七個把 LLM 放進產品的模式。單元 3C 的主線。模型與數字是當時的。用於：M3-08 到 M3-10。
- [How to Match LLM Patterns to Problems（Eugene Yan，2023-08-13）](https://eugeneyan.com/writing/llm-problems/)
  上文的後續，從遇到的問題反查該用哪個模式。用於：M3-08、M3-10。
- [Evaluating the Effectiveness of LLM-Evaluators（Eugene Yan，2024-08-18）](https://eugeneyan.com/writing/llm-evaluators/)
  整理評分模型的研究與偏差實驗。用於：M3-10。
- [Prompt caching（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
  提示快取的順序、期限與費用。用於：M3-08，設定前先查現行數字。
- [Claude API errors（Claude Platform Docs）](https://platform.claude.com/docs/en/api/errors)
  錯誤代碼與 SDK 的重試規則。用於：M0-00，以及決定哪些失敗要自己處理。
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
- [Effective harnesses for long-running agents（Anthropic，2025-11-26）](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)
  讓 agent 跨越多個 context 持續工作的做法。單元 2A 的主線。用於：M2-01、M2-02。
- [Quickstart: autonomous-coding（Anthropic）](https://github.com/anthropics/claude-quickstarts/tree/main/autonomous-coding)
  上文附的範例，包含 initializer 與 coding agent 的完整 prompt。用於：單元 2A 之後，用真的模型試一次。
- [Prompting best practices（Claude Platform Docs）](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
  包含跨多個 context 工作的現行官方建議。用於：M2-01，撰寫開工 prompt 前查證。
- [Harness design for long-running application development（Anthropic，2026-03-24）](https://www.anthropic.com/research/harness-design-long-running-apps)
  把規劃、實作與驗收分給不同角色，以及如何簡化 harness。單元 2B 的主線。用於：M2-03、M2-04。
- [The components of agent memory（Anthropic，2026-11-06）](https://www.anthropic.com/research/components-of-agent-memory)
  四層記憶、什麼值得記，以及在背景整理記憶。單元 2C 的主線。用於：M2-05 到 M2-07。
- [Cookbook: Dreaming with a dynamic workflow（Anthropic）](https://platform.claude.com/cookbook/managed-agents-cma-dreaming-with-a-dynamic-workflow)
  背景整理的範例實作。用於：M2-07 之後，用真的模型試一次。
- [Scaling Managed Agents: Decoupling the brain from the hands（Anthropic，2026-04-08）](https://www.anthropic.com/research/managed-agents)
  把紀錄、harness 與 sandbox 分開的理由與介面。單元 4A 的主線。用於：M4-01、M4-02。
- [Claude Managed Agents overview（Claude Platform Docs）](https://platform.claude.com/docs/en/managed-agents/overview)
  上文架構的代管服務。用於：M4-01 之後，評估要自建還是用代管的。
- [Events and streaming（Claude Platform Docs）](https://platform.claude.com/docs/en/managed-agents/events-and-streaming)
  代管服務的事件格式與讀取方式。用於：M4-02，對照自己設計的事件。
- [Vaults（Claude Platform Docs）](https://platform.claude.com/docs/en/managed-agents/vaults)
  憑證佔位符與允許的主機。用於：M4-02，查證現行做法。
- [Building agents with the Claude Agent SDK](https://claude.com/resources/articles/building-agents-with-the-claude-agent-sdk)（Anthropic，2025-09-29）
  Agent 的四步驟迴圈，以及給它一台電腦的理由。單元 4B 的主線。用於：M4-03。
- Claude Agent SDK 官方文件：[Overview](https://code.claude.com/docs/en/agent-sdk/overview)、[Agent loop](https://code.claude.com/docs/en/agent-sdk/agent-loop)、[Hooks](https://code.claude.com/docs/en/agent-sdk/hooks)、[Permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
  Hook 的執行順序、出錯時的行為、權限規則與上限。用於：M4-03，動手前查證現行版本。
- Claude Agent SDK 部署文件：[Hosting](https://code.claude.com/docs/en/agent-sdk/hosting)、[Secure deployment](https://code.claude.com/docs/en/agent-sdk/secure-deployment)
  子程序、磁碟上的紀錄與隔離方式。用於：M4-03，準備上線時。
- [OWASP Top 10 for LLM Applications 2026（OWASP GenAI Security Project，2026-08-04）](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/README.md)
  LLM 應用的十種風險，每一項一份原檔。單元 5A 的主線。用於：M5-01 到 M5-04、OWASP 2026 風險速查。
- [Appendix B: LLM Application Architecture and Threat Modeling（同上）](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/final/Appendix_B_LLM_Application_Architecture_and_Threat_Modeling.md)
  架構圖與威脅建模的附錄。用於：M5-04 之後，替自己的系統畫資料流。
- [OWASP Top 10 for Agentic Applications 2026（OWASP GenAI Security Project，PDF 封面日期 2025 年 12 月）](https://genai.owasp.org/wp-content/uploads/2026/11/OWASP-Top-10-for-Agentic-Applications-2026-12.6-1-1.pdf)
  Agent 應用的十種風險（ASI01 到 ASI10），附事件清單。[總覽頁](https://genai.owasp.org/top-10-for-agentic-applications-2026/)。裡面引用的 LLM 編號是 2025 年版。單元 5B 的主線。用於：M5-05 到 M5-07、OWASP 2026 風險速查。
- [Appendix A: Related Framework Mappings（LLM 2026 原檔）](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/final/Appendix_A_Related_Framework_Mappings.md)
  用 2026 年版編號寫的 LLM 與 ASI 對照。用於：OWASP 2026 風險速查的對照表。
- [Patterns for Building Cybersecurity Evals（Eugene Yan，2026-06-21）](https://eugeneyan.com/writing/cybersecurity-evals)
  七個資安 benchmark 怎麼設計目標、難度與 grader。單元 5C 的主線。用於：M5-08。
- [Forward Deployed Engineer Roadmap（Amit Shekhar，2026-12-24 查看）](https://github.com/amitshekhariitbhu/forward-deployed-engineer-roadmap)
  從 LLM 基礎到把 AI 系統帶進客戶環境的學習路線。Module 6 的主線，只取前面沒有教過的部分。用於：M6-01 到 M6-03。
- [AI System Design（Amit Shekhar，2026-12-24 查看）](https://github.com/amitshekhariitbhu/ai-system-design)
  延遲、成本、容錯與八步設計法。用於：M6-01、M6-03。
- [Outcome School Blog](https://outcomeschool.com/blog)
  上面路線圖連結的文章，包含 LLM gateway、語音 agent 與 [shadow deployment](https://outcomeschool.com/blog/shadow-deployment)（2026-12-08）。用於：M6-01 到 M6-03。
- [Promptfoo 文件](https://www.promptfoo.dev/docs/intro/)
  把題目寫成設定檔，批次跑 eval 與紅隊測試。用於：M3-01、M5-08 之後，換成真的模型。
- [OpenTelemetry GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/)
  模型呼叫的 trace 欄位該怎麼命名。用於：M0-10、M6-01 之後，讓紀錄能換平台。
- [Arize Phoenix 文件](https://arize.com/docs/phoenix)
  看 trace 與做評估的工具。用於：M3-05 之後，在介面上讀 trace、標註錯誤。
- [aie-book（Chip Huyen，2026-12-25 查看）](https://github.com/chiphuyen/aie-book)
  《AI Engineering》的公開配套資源庫。Module 7 只參考它的主題與公開連結。Repo 沒有授權檔，視為保留所有權利，所以課文、圖與例子都是自己寫的，沒有引用付費書籍或它的章節摘要。用於：Module 7。
- [Generation configurations: temperature, top-k, top-p, and test time compute（Chip Huyen，2024-01-16）](https://huyenchip.com/2024/01/16/sampling.html)
  取樣參數怎麼影響輸出。用於：M7-01。
- [Defeating Nondeterminism in LLM Inference（Thinking Machines，2025-09-10）](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/)
  為什麼溫度 0 仍會得到不同結果。用於：M7-01。
- [Why language models hallucinate（OpenAI，2025-09-05）](https://openai.com/index/why-language-models-hallucinate/)
  訓練與評比怎麼獎勵猜測。用於：M7-01。
- 論文摘要：[InstructGPT](https://arxiv.org/abs/2203.02155)、[Siren's Song in the AI Ocean](https://arxiv.org/abs/2309.01219)
  後訓練的效果，以及幻覺的分類。只讀了摘要。用於：M7-01。
- 取樣參數的現況（2026-12-25 查看）：[Claude API 版本遷移](https://platform.claude.com/docs/en/api/migration-2026-10-21)、[Gemini text generation](https://aistudio.google.com/docs/text-generation)、[OpenAI reasoning](https://developers.openai.com/api/docs/guides/reasoning)
  哪些模型還收 `temperature`。用於：M7-01，動手前查證現行版本。
- Claude 的結構化輸出文件：[Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)、[Schema rules](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules)、[Troubleshooting](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting)
  支援的 schema、停止原因與錯誤處理。用於：M7-02。
- [Structured model outputs（OpenAI）](https://developers.openai.com/api/docs/guides/structured-outputs)
  另一家的做法與限制。用於：M7-02。
- [A Guide to Structured Generation Using Constrained Decoding（Aidan Cooper，2024-04-08）](https://www.aidancooper.co.uk/constrained-decoding/)、[Fast JSON Decoding with Compressed Finite State Machine（LMSYS，2024-02-05）](https://lmsys.org/blog/2024-02-05-compressed-fsm/)
  約束解碼的原理。用於：M7-02。
- [Contextual Retrieval（Anthropic，2024-09-19）](https://www.anthropic.com/research/contextual-retrieval)
  脈絡前綴、BM25 加 embedding、reranking，以及各自降低多少失敗率。單元 7B 的主線。用於：M7-03、M7-04。
- [Chunking Strategies for LLM Applications（Pinecone，頁面標示 2026-10-22）](https://www.pinecone.io/learn/chunking-strategies/)
  固定長度與依結構切塊的取捨，以及怎麼比較大小。用於：M7-03。
- [A deep dive into the world's smartest email AI（Shortwave，2023-10-17）](https://www.shortwave.com/blog/deep-dive-into-worlds-smartest-email-ai/)
  真實產品的問題改寫、過濾與兩階段重排。文中的模型是當時的。用於：M7-04。
- 檢索指標與元件文件（2026-12-25 查看）：Ragas 的 [Context Recall](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/context_recall/) 與 [Faithfulness](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/faithfulness/)、Elasticsearch 的 [Reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion)、Cohere 的 [Rerank](https://docs.cohere.com/docs/rerank-overview)
  用於：M7-04，換成真的元件時。
- 論文摘要：[Retrieval-Augmented Generation](https://arxiv.org/abs/2005.11401)、[RAG for LLMs: A Survey](https://arxiv.org/abs/2312.10997)、[Lost in the Middle](https://arxiv.org/abs/2307.03172)
  RAG 的由來、整體分類，以及長 context 的弱點。只讀了摘要。用於：M7-03、M7-04。
- 沒有採用的連結（2026-12-25）：Stanford《Introduction to Information Retrieval》（`nlp.stanford.edu/IR-book`）連不上；LangChain 的 text splitters 頁面已轉到產品總覽。課文沒有引用它們，通用的檢索觀念標為「補充」。
- [Mastering LLM Techniques: Inference Optimization（NVIDIA，2023-11-17）](https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/)
  Prefill、decode、KV cache、批次與量化。單元 7C 推論部分的主線。用於：M7-06。
- [Continuous batching（Anyscale，2023-06-22）](https://www.anyscale.com/blog/continuous-batching-llm-inference)、[Techniques for KV Cache Optimization（Omri Mallis，2024-02-25）](https://www.omrimallis.com/posts/techniques-for-kv-cache-optimization/)
  隨到隨補的批次，以及 KV cache 為什麼占記憶體。只讀了前半。用於：M7-06。
- vLLM 文件（2026-12-25 查看）：[Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/)、[Disaggregated Prefilling](https://docs.vllm.ai/en/latest/features/disagg_prefill/)
  前綴快取只省讀取；分離式推論仍是實驗功能。用於：M7-06。
- 微調的現況（2026-12-25 查看）：OpenAI 的 [Supervised fine-tuning](https://developers.openai.com/api/docs/guides/supervised-fine-tuning)、[Model optimization](https://developers.openai.com/api/docs/guides/model-optimization) 與 [Deprecations](https://developers.openai.com/api/docs/deprecations)、Amazon Bedrock 的 [模型客製化](https://docs.aws.amazon.com/bedrock/latest/userguide/custom-models.html)
  需要多少例子，以及供應商停用服務的真實例子。OpenAI 的自助微調已在 2026-12-15 關閉。用於：M7-05。
- [Choosing the right model（Claude）](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model)
  從小的或從強的模型開始，再用自己的測試題比較。用於：M7-05。
- PEFT 與 LoRA：[Hugging Face 的說明](https://huggingface.co/docs/peft/main/en/conceptual_guides/lora)、[Cameron R. Wolfe 的概覽](https://cameronrwolfe.substack.com/p/easily-train-a-specialized-llm-peft)
  只讀了相關段落。用於：M7-05。
- 論文摘要：[Fine-Tuning or Retrieval?](https://arxiv.org/abs/2312.05934)、[LoRA](https://arxiv.org/abs/2106.09685)、[QLoRA](https://arxiv.org/abs/2305.14314)、[DistServe](https://arxiv.org/abs/2401.09670)、[PagedAttention](https://arxiv.org/abs/2309.06180)
  只讀了摘要。前三篇用於 M7-05，後兩篇用於 M7-06。
- 單元 7C 沒有採用的連結（2026-12-25）：João Lages 在 Medium 的 KV cache 圖解回傳 403；Character.AI 的推論文章已轉到部落格首頁。`platform.openai.com` 的文件已轉到 `developers.openai.com`，上面列的是新網址。

## Roadmap

Module 0 到 7 的 56 課已完成。以下還沒有頁面：

- 獨立實戰 Repo（Go／TS）：真實 API、Queue、MCP、pgvector、Trace 標註與 Promptfoo

## Wisdom (Communities)

- [Claude 官方 Discord](https://www.anthropic.com/discord)
  用於：問實作問題、看別人正在做什麼。
- [Latent Space 社群](https://www.latent.space/p/community)
  AI engineer 社群，Discord 有職缺頻道。用於：了解業界實務與職缺要求。

## Gaps

- 還沒找台灣本地的 AI Product Backend 社群與實際職缺要求
