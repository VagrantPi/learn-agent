// 課程結構的唯一資料來源。首頁、側欄、麵包屑與上下課都由這裡產生。
// 新增課程：在對應的 unit 加一筆 lesson。尚未開始的單元 lessons 留空，只會出現在首頁的 Roadmap。
// 所有 path 都相對於 repo 根目錄，不要以 / 開頭。
const CURRICULUM = {
  modules: [
    {
      id: "m0",
      label: "Module 0",
      title: "Agent 基礎與工作流",
      summary: "判斷何時不需要 agent，學會五種 workflow，最後做出能上線的客服 agent。",
      status: "done", // done：已完整上線　in-progress：還有單元未完成　planned：尚未開始
      units: [
        {
          code: "0",
          title: "Building effective agents（2024/12）",
          sourceUrl: "https://www.anthropic.com/research/building-effective-agents",
          lessons: [
            { code: "M0-00", title: "LLM 是一個不記得你的 API", short: "LLM API 與 tool_use", summary: "請求與回應的 JSON、messages、token，以及 tool_use 的兩趟往返", path: "lessons/00-foundations/00-llm-api-basics.html" },
            { code: "M0-01", title: "下一步由誰決定？", short: "workflow 還是 agent", summary: "workflow 與 agent 的差別，以及何時不該用 agent", path: "lessons/00-foundations/01-workflow-vs-agent.html" },
            { code: "M0-02", title: "模型只會提出要求，動手的是你的程式", short: "augmented LLM", summary: "檢索、工具與記憶，一次工具呼叫的完整往返", path: "lessons/00-foundations/02-augmented-llm.html", codePath: "code/00-foundations/02-augmented-llm" },
            { code: "M0-03", title: "把一件難事拆成幾件簡單的事", short: "Prompt chaining", summary: "Prompt chaining，以及步驟之間的 gate", path: "lessons/00-foundations/03-prompt-chaining.html", codePath: "code/00-foundations/03-prompt-chaining" },
            { code: "M0-04", title: "先分類，再交給專門的流程", short: "Routing", summary: "Routing、structured outputs，以及量測準確率", path: "lessons/00-foundations/04-routing.html", codePath: "code/00-foundations/04-routing" },
            { code: "M0-05", title: "同時做，為了更快或更有把握", short: "Parallelization", summary: "分工與投票、併發上限、部分失敗", path: "lessons/00-foundations/05-parallelization.html", codePath: "code/00-foundations/05-parallelization" },
            { code: "M0-06", title: "要做哪些事，由模型看過才決定", short: "Orchestrator-workers", summary: "Orchestrator-workers 與計畫檢查", path: "lessons/00-foundations/06-orchestrator-workers.html", codePath: "code/00-foundations/06-orchestrator-workers" },
            { code: "M0-07", title: "一個寫，一個挑毛病，改到合格為止", short: "Evaluator-optimizer", summary: "Evaluator-optimizer、停止條件、evaluator 校準", path: "lessons/00-foundations/07-evaluator-optimizer.html", codePath: "code/00-foundations/07-evaluator-optimizer" },
            { code: "M0-08", title: "把方向盤交給模型，煞車留在自己手上", short: "agent 迴圈", summary: "手寫 agent 迴圈、真人核准、idempotency", path: "lessons/00-foundations/08-agent-loop.html", codePath: "code/00-foundations/08-agent-loop" },
            { code: "M0-09", title: "讓模型很難用錯你的工具", short: "工具設計", summary: "工具說明、防呆與錯誤訊息", path: "lessons/00-foundations/09-tool-design.html", codePath: "code/00-foundations/09-tool-design" },
            { code: "M0-10", title: "能展示的 demo，和敢上線的產品", short: "客服 agent 作品", summary: "整合成客服 agent，加上 evals、成本與觀測", path: "lessons/00-foundations/10-support-agent.html", codePath: "code/00-foundations/10-support-agent" },
          ],
        },
      ],
    },
    {
      id: "m1",
      label: "Module 1",
      title: "Tool 設計、Context 與 MCP",
      summary: "決定該給 agent 哪些工具與內容，讓長任務不失焦，並用 eval 證明改動有效。",
      status: "done",
      units: [
        {
          code: "1A",
          title: "Writing effective tools for agents — with agents（2025/09）",
          sourceUrl: "https://www.anthropic.com/research/writing-tools-for-agents",
          lessons: [
            { code: "M1-01", title: "別把 REST API 直接交給模型", short: "工具的範圍與命名", summary: "合併工具、命名空間，以及規格的固定成本", path: "lessons/01-tool-context-mcp/01-tool-naming-and-scoping.html", codePath: "code/01-tool-context-mcp/01-tool-naming-and-scoping" },
            { code: "M1-02", title: "工具回傳的每個字，模型都要讀", short: "工具回傳設計", summary: "語意化識別符、response_format、截斷與錯誤訊息", path: "lessons/01-tool-context-mcp/02-tool-response-design.html", codePath: "code/01-tool-context-mcp/02-tool-response-design" },
            { code: "M1-03", title: "先量再改，改完再量", short: "用 eval 改進工具", summary: "用 eval 與 transcript 找出工具的問題，決定能不能上線", path: "lessons/01-tool-context-mcp/03-eval-driven-tool-iteration.html", codePath: "code/01-tool-context-mcp/03-eval-driven-tool-iteration" },
          ],
        },
        {
          code: "1B",
          title: "Effective context engineering for AI agents（2025/09）",
          sourceUrl: "https://www.anthropic.com/research/effective-context-engineering-for-ai-agents",
          lessons: [
            { code: "M1-04", title: "放得下，不代表該放進去", short: "該放什麼進 context", summary: "context rot、適當高度的 prompt，以及按需載入", path: "lessons/01-tool-context-mcp/04-context-rot-and-altitude.html", codePath: "code/01-tool-context-mcp/04-context-rot-and-altitude" },
            { code: "M1-05", title: "對話越來越長，該丟掉什麼？", short: "清理與壓縮歷史", summary: "清除舊的工具結果、壓縮，以及怎麼確認沒有遺漏", path: "lessons/01-tool-context-mcp/05-compaction-and-tool-clearing.html", codePath: "code/01-tool-context-mcp/05-compaction-and-tool-clearing" },
            { code: "M1-06", title: "別讓搜尋過程占滿主視窗", short: "筆記與 sub-agent", summary: "外部筆記、context 隔離，以及中斷後怎麼接續", path: "lessons/01-tool-context-mcp/06-structured-notes-and-subagents.html", codePath: "code/01-tool-context-mcp/06-structured-notes-and-subagents" },
          ],
        },
        {
          code: "1C",
          title: "Code execution with MCP: Building more efficient agents（2025/11）",
          sourceUrl: "https://www.anthropic.com/research/code-execution-with-mcp",
          lessons: [
            { code: "M1-07", title: "讓模型寫程式，不要讓它搬資料", short: "用程式呼叫工具", summary: "工具定義與中間結果的浪費、漸進揭露、個資代號，以及 sandbox 的成本", path: "lessons/01-tool-context-mcp/07-code-execution-with-mcp.html", codePath: "code/01-tool-context-mcp/07-code-execution-with-mcp" },
            { code: "M1-08", title: "這次寫好的程式，下次直接用", short: "保存狀態與 skill", summary: "可以接續的中間結果、skill 的三層載入，以及驗證過才存", path: "lessons/01-tool-context-mcp/08-state-and-skills.html", codePath: "code/01-tool-context-mcp/08-state-and-skills" },
          ],
        },
      ],
    },
    {
      id: "m2",
      label: "Module 2",
      title: "長任務 Harness 與記憶層",
      summary: "讓 agent 跨越多個 context 接力工作，每一步都能驗證、能退回，也接得下去。",
      status: "done",
      units: [
        {
          code: "2A",
          title: "Effective harnesses for long-running agents（2025/11）",
          sourceUrl: "https://www.anthropic.com/research/effective-harnesses-for-long-running-agents",
          lessons: [
            { code: "M2-01", title: "下一個接手的，什麼都不記得", short: "跨 session 交接", summary: "initializer 與 coding agent、交接檔案，以及開工到收工的固定流程", path: "lessons/02-harnesses-and-memory/01-cross-session-handoff.html", codePath: "code/02-harnesses-and-memory/01-cross-session-handoff" },
            { code: "M2-02", title: "一次做一項，通過驗證才算數", short: "功能清單與逐項推進", summary: "功能清單、checkpoint 與還原、端到端驗證，以及守門器", path: "lessons/02-harnesses-and-memory/02-feature-list-and-incremental-progress.html", codePath: "code/02-harnesses-and-memory/02-feature-list-and-incremental-progress" },
          ],
        },
        {
          code: "2B",
          title: "Harness design for long-running application development（2026/03）",
          sourceUrl: "https://www.anthropic.com/research/harness-design-long-running-apps",
          lessons: [
            { code: "M2-03", title: "寫的人，不替自己打分數", short: "規劃、實作與驗收分開", summary: "planner、generator、evaluator 的分工、權限與檔案交接，以及值不值得", path: "lessons/02-harnesses-and-memory/03-planner-generator-evaluator.html", codePath: "code/02-harnesses-and-memory/03-planner-generator-evaluator" },
            { code: "M2-04", title: "動手前，先說好怎樣算完成", short: "Sprint contract 與校準", summary: "可驗證的契約、硬性門檻、誤放行與誤攔截，以及拿掉多餘的零件", path: "lessons/02-harnesses-and-memory/04-sprint-contract-and-calibration.html", codePath: "code/02-harnesses-and-memory/04-sprint-contract-and-calibration" },
          ],
        },
        {
          code: "2C",
          title: "The components of agent memory（2026/11）",
          sourceUrl: "https://www.anthropic.com/research/components-of-agent-memory",
          lessons: [
            { code: "M2-05", title: "全部留底，只帶重點", short: "分層記憶與 transcript", summary: "四層記憶、什麼值得記，以及依預算組裝每次都要帶的內容", path: "lessons/02-harnesses-and-memory/05-memory-layers-and-transcripts.html", codePath: "code/02-harnesses-and-memory/05-memory-layers-and-transcripts" },
            { code: "M2-06", title: "舊的別刪，但要知道哪個算數", short: "會更新的筆記與 wiki", summary: "取代過期的筆記、保留歷史與出處，以及 wiki 什麼時候有用", path: "lessons/02-harnesses-and-memory/06-memory-notes-and-wiki.html", codePath: "code/02-harnesses-and-memory/06-memory-notes-and-wiki" },
            { code: "M2-07", title: "趁沒人等的時候，把記憶整理好", short: "背景整理與生命週期", summary: "背景整理、寫入前的關卡、過期與刪除，以及 Module 2 總結", path: "lessons/02-harnesses-and-memory/07-memory-dreaming-and-lifecycle.html", codePath: "code/02-harnesses-and-memory/07-memory-dreaming-and-lifecycle" },
          ],
        },
      ],
    },
    {
      id: "m3",
      label: "Module 3",
      title: "Evals 評估與生產模式",
      summary: "用可以重跑的評估，確認 agent 真的變好，也沒有弄壞原本會的。",
      status: "done",
      units: [
        {
          code: "3A",
          title: "Demystifying evals for AI agents（2026/01）",
          sourceUrl: "https://www.anthropic.com/research/demystifying-evals-for-ai-agents",
          lessons: [
            { code: "M3-01", title: "一次通過，不代表做得到", short: "Eval 的組成與兩種題組", summary: "題目、trial 與 outcome 怎麼接起來，以及能力題組何時畢業成回歸題組", path: "lessons/03-evals-and-patterns/01-eval-anatomy-and-types.html", codePath: "code/03-evals-and-patterns/01-eval-anatomy-and-types" },
            { code: "M3-02", title: "能用程式判斷的，就不要問模型", short: "Grader 的選擇與設計", summary: "程式、模型與真人三種評分的選擇、組合，以及評分壞掉時怎麼辦", path: "lessons/03-evals-and-patterns/02-grader-selection-and-design.html", codePath: "code/03-evals-and-patterns/02-grader-selection-and-design" },
            { code: "M3-03", title: "考場沒清乾淨，分數就不算數", short: "各類 agent 的評估與路線", summary: "每次從乾淨的環境開始、四類 agent 各檢查什麼，以及從零建置的步驟", path: "lessons/03-evals-and-patterns/03-agent-type-evals-and-roadmap.html", codePath: "code/03-evals-and-patterns/03-agent-type-evals-and-roadmap" },
          ],
        },
        {
          code: "3B",
          title: "Hamel Husain：evals 三部曲與 AI Evals FAQ（2024/03–2026/09）",
          sourceUrl: "https://hamel.dev/blog/posts/evals-faq/",
          lessons: [
            { code: "M3-04", title: "改了 prompt，怎麼知道真的變好？", short: "三層評估與改善飛輪", summary: "便宜的檢查先跑、逐題和目前版本比較，再把線上的失敗接回來", path: "lessons/03-evals-and-patterns/04-eval-flywheel-and-three-levels.html", codePath: "code/03-evals-and-patterns/04-eval-flywheel-and-three-levels" },
            { code: "M3-05", title: "先讀完再分類，分完再決定要量什麼", short: "錯誤分析", summary: "從逐筆讀 trace、寫筆記，到歸類、計數，找出最該修的失敗", path: "lessons/03-evals-and-patterns/05-error-analysis-and-coding.html", codePath: "code/03-evals-and-patterns/05-error-analysis-and-coding" },
            { code: "M3-06", title: "評分的模型，自己也要先考試", short: "Judge 的打造與校準", summary: "寫一個只抓一種失敗的 judge，用三份標註資料與四格件數驗證它", path: "lessons/03-evals-and-patterns/06-llm-as-a-judge-calibration.html", codePath: "code/03-evals-and-patterns/06-llm-as-a-judge-calibration" },
            { code: "M3-07", title: "沒有使用者也能開始，有了使用者更不能停", short: "合成資料與線上評估", summary: "有結構地產生題目、挑選線上紀錄，並決定每個 eval 多久跑一次", path: "lessons/03-evals-and-patterns/07-synthetic-data-and-production-evals.html", codePath: "code/03-evals-and-patterns/07-synthetic-data-and-production-evals" },
          ],
        },
        {
          code: "3C",
          title: "Eugene Yan：Patterns for Building LLM-based Systems & Products（2023/07）",
          sourceUrl: "https://eugeneyan.com/writing/llm-patterns/",
          lessons: [
            { code: "M3-08", title: "同一個答案，可以給下一個人嗎？", short: "快取與防禦性 UX", summary: "什麼回答能重用、key 該放什麼，以及 AI 答錯或答不出來時的畫面", path: "lessons/03-evals-and-patterns/08-caching-and-defensive-ux.html", codePath: "code/03-evals-and-patterns/08-caching-and-defensive-ux" },
            { code: "M3-09", title: "模型的前後，各站一個守衛", short: "線上護欄與回饋迴圈", summary: "輸入與輸出的檢查、重試與降級，再把使用者的反應變成改善的材料", path: "lessons/03-evals-and-patterns/09-guardrails-and-feedback-flywheel.html", codePath: "code/03-evals-and-patterns/09-guardrails-and-feedback-flywheel" },
            { code: "M3-10", title: "換個順序，裁判就改口了", short: "評分偏差與模式總整理", summary: "位置、長度與自我偏好三種偏差怎麼抓，以及遇到問題該用哪個模式", path: "lessons/03-evals-and-patterns/10-judge-biases-and-llm-patterns.html", codePath: "code/03-evals-and-patterns/10-judge-biases-and-llm-patterns" },
          ],
        },
      ],
    },
    {
      id: "m4",
      label: "Module 4",
      title: "後端規模化與部署邊界",
      summary: "把做決定的模型和執行動作的環境分開，讓 agent 能大量、安全地運作。",
      status: "done",
      units: [
        {
          code: "4A",
          title: "Scaling Managed Agents: Decoupling the brain from the hands（2026/04）",
          sourceUrl: "https://www.anthropic.com/research/managed-agents",
          lessons: [
            { code: "M4-01", title: "容器掛了，為什麼整個工作都不見？", short: "大腦與雙手分離", summary: "把紀錄、harness 與 sandbox 分開，任何一個掛掉都能換新的接續。", path: "lessons/04-scaling-and-deployment/01-decoupling-harness-and-sandbox.html", codePath: "code/04-scaling-and-deployment/01-decoupling-harness-and-sandbox" },
            { code: "M4-02", title: "錢退了，但沒有人記得", short: "事件重播與憑證隔離", summary: "當機後從紀錄復原，副作用只發生一次，金鑰不進 sandbox。", path: "lessons/04-scaling-and-deployment/02-event-log-recovery-and-credentials.html", codePath: "code/04-scaling-and-deployment/02-event-log-recovery-and-credentials" },
          ],
        },
        {
          code: "4B",
          title: "選修：Building agents with the Claude Agent SDK（2025/09）",
          sourceUrl: "https://claude.com/resources/articles/building-agents-with-the-claude-agent-sdk",
          lessons: [
            { code: "M4-03", title: "選修：SDK 幫你跑迴圈，但不替你負責", short: "選修：Agent SDK 的邊界", summary: "手寫、用 SDK 或自建架構怎麼選，以及守在工具前面的 hook。", path: "lessons/04-scaling-and-deployment/03-claude-agent-sdk-boundaries.html", codePath: "code/04-scaling-and-deployment/03-claude-agent-sdk-boundaries" },
          ],
        },
      ],
    },
    {
      id: "m5",
      label: "Module 5",
      title: "AI 應用安全與威脅建模",
      summary: "用公開的風險清單，系統化地檢查 agent 會怎麼被攻擊。",
      status: "done",
      units: [
        {
          code: "5A",
          title: "OWASP GenAI LLM Top 10 2026（2026/08）",
          sourceUrl: "https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/README.md",
          lessons: [
            { code: "M5-01", title: "模型一定會被騙，所以先想好後果", short: "注入與隱藏內容", summary: "外部文字會變成指令，祕密不該放進 prompt。假設模型上當，限制後果。", path: "lessons/05-ai-security/01-prompt-injection-and-hidden-context.html", codePath: "code/05-ai-security/01-prompt-injection-and-hidden-context" },
            { code: "M5-02", title: "模型看過的，就算外洩了", short: "敏感資料與向量檢索", summary: "權限寫進查詢條件，刪除要連向量一起，只有向量外流也算外洩。", path: "lessons/05-ai-security/02-sensitive-data-and-vector-weaknesses.html", codePath: "code/05-ai-security/02-sensitive-data-and-vector-weaknesses" },
            { code: "M5-03", title: "模型說的話，不能直接變成動作", short: "過度授權與輸出處理", summary: "動作先查證再執行，文字依去處處理，不需要的能力就拿掉。", path: "lessons/05-ai-security/03-excessive-agency-and-output-handling.html", codePath: "code/05-ai-security/03-excessive-agency-and-output-handling" },
            { code: "M5-04", title: "裝進來的要審查，花出去的要有上限", short: "供應鏈與用量上限", summary: "釘選與審查裝進來的零件，替用量設硬上限，附上線前檢查表。", path: "lessons/05-ai-security/04-supply-chain-and-unbounded-consumption.html", codePath: "code/05-ai-security/04-supply-chain-and-unbounded-consumption" },
          ],
        },
        {
          code: "5B",
          title: "OWASP Top 10 for Agentic Applications 2026（2025/12）",
          sourceUrl: "https://genai.owasp.org/top-10-for-agentic-applications-2026/",
          lessons: [
            { code: "M5-05", title: "目標會被改掉，權限不能跟著放大", short: "目標、工具與身分", summary: "替每個任務簽發剛好夠用的權杖，偏離目標的第一步就停下來。", path: "lessons/05-ai-security/05-agentic-goals-tools-and-identity.html", codePath: "code/05-ai-security/05-agentic-goals-tools-and-identity" },
            { code: "M5-06", title: "今天審過的，明天可能已經不同", short: "動態工具、程式碼與記憶", summary: "工具、程式碼與記憶在執行期間還會變，各放一道閘門，出事能退回。", path: "lessons/05-ai-security/06-agentic-supply-chain-code-and-memory.html", codePath: "code/05-ai-security/06-agentic-supply-chain-code-and-memory" },
            { code: "M5-07", title: "每個 agent 都沒壞，系統卻停不下來", short: "多 agent 與失控", summary: "逐則檢查 agent 之間的訊息，設計看得懂的核准單，並且隨時能停。", path: "lessons/05-ai-security/07-multi-agent-cascade-and-rogue-agents.html", codePath: "code/05-ai-security/07-multi-agent-cascade-and-rogue-agents" },
          ],
        },
        {
          code: "5C",
          title: "Patterns for Building Cybersecurity Evals（2026/06）",
          sourceUrl: "https://eugeneyan.com/writing/cybersecurity-evals",
          lessons: [
            { code: "M5-08", title: "自己說擋下了，不算擋下", short: "資安 eval", summary: "藏一個假的祕密，看它有沒有跑到外面，並用對照組證明題目有效。", path: "lessons/05-ai-security/08-cybersecurity-evals.html", codePath: "code/05-ai-security/08-cybersecurity-evals" },
          ],
        },
      ],
    },
    {
      id: "m6",
      label: "Module 6",
      title: "系統設計與前線落地收尾",
      summary: "補上 AI gateway 與即時語音，再把前面的模組組合起來，帶進客戶的環境。",
      status: "done",
      units: [
        {
          code: "6",
          title: "Forward Deployed Engineer Roadmap（未重疊的部分）",
          sourceUrl: "https://github.com/amitshekhariitbhu/forward-deployed-engineer-roadmap",
          lessons: [
            { code: "M6-01", title: "所有呼叫，走同一個門口", short: "AI gateway 與計量", summary: "所有模型呼叫走同一個門口：選模型、換備援，每一塊錢只記一次。", path: "lessons/06-system-design-and-fde/01-ai-gateway-latency-and-metering.html", codePath: "code/06-system-design-and-fde/01-ai-gateway-latency-and-metering" },
            { code: "M6-02", title: "你一開口，它就要閉嘴", short: "即時語音架構", summary: "比較三種語音架構，並在客人插話時，讓舊的回覆從每一層消失。", path: "lessons/06-system-design-and-fde/02-realtime-voice-agent-architecture.html", codePath: "code/06-system-design-and-fde/02-realtime-voice-agent-architecture" },
            { code: "M6-03", title: "能展示，不等於能上線", short: "系統設計與前線落地", summary: "用六步寫出能審查的設計，再陪客戶從 demo 走到真的上線。", path: "lessons/06-system-design-and-fde/03-system-design-and-engagement-lifecycle.html", codePath: "code/06-system-design-and-fde/03-system-design-and-engagement-lifecycle" },
          ],
        },
      ],
    },
    {
      id: "m7",
      label: "Module 7",
      title: "模型基礎、RAG 檢索與推論選型",
      summary: "模型怎麼選出每一個字、為什麼會說錯，怎麼把它的輸出變成可以信任的資料，怎麼替它找到對的文件，以及怎麼選模型、看懂推論的成本。",
      status: "done",
      units: [
        {
          code: "7A",
          title: "取樣行為、幻覺與結構化輸出",
          sourceUrl: "https://github.com/chiphuyen/aie-book",
          lessons: [
            { code: "M7-01", title: "它不是在查資料，是在選下一個詞", short: "取樣與幻覺", summary: "看懂 Temperature、Top-k、Top-p，知道為什麼不能指望每次都一樣。", path: "lessons/07-model-basics-and-rag/01-sampling-and-hallucination.html", codePath: "code/07-model-basics-and-rag/01-sampling-and-hallucination" },
            { code: "M7-02", title: "格式對了，不代表可以存進去", short: "結構化輸出與 Schema", summary: "用三層檢查擋住格式錯、沒寫完和不合理的資料，並知道何時該停。", path: "lessons/07-model-basics-and-rag/02-structured-outputs-and-schemas.html", codePath: "code/07-model-basics-and-rag/02-structured-outputs-and-schemas" },
          ],
        },
        {
          code: "7B",
          title: "RAG 檢索工程：Contextual Retrieval 與混合搜尋",
          sourceUrl: "https://www.anthropic.com/research/contextual-retrieval",
          lessons: [
            { code: "M7-03", title: "切錯一刀，「不適用」就不見了", short: "切塊與 Metadata", summary: "選對切法，讓每一段單獨看也懂，並帶著權限、版本與出處。", path: "lessons/07-model-basics-and-rag/03-chunking-and-metadata-design.html", codePath: "code/07-model-basics-and-rag/03-chunking-and-metadata-design" },
            { code: "M7-04", title: "答錯了，先別怪模型", short: "混合搜尋、重排與檢索評估", summary: "合併關鍵字與語意搜尋，並分辨錯在搜尋、排序還是模型。", path: "lessons/07-model-basics-and-rag/04-hybrid-search-reranking-and-rag-eval.html", codePath: "code/07-model-basics-and-rag/04-hybrid-search-reranking-and-rag-eval" },
          ],
        },
        {
          code: "7C",
          title: "模型選型、RAG vs Fine-tuning 決策與推論最佳化觀念",
          sourceUrl: "https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/",
          lessons: [
            { code: "M7-05", title: "先問它缺什麼，再決定要不要訓練", short: "模型選型與 RAG、微調的取捨", summary: "分清缺資料還是做不好，再用硬性條件和自己的測試題選模型。", path: "lessons/07-model-basics-and-rag/05-model-selection-and-rag-vs-finetuning.html", codePath: "code/07-model-basics-and-rag/05-model-selection-and-rag-vs-finetuning" },
            { code: "M7-06", title: "第一個字很慢，和每個字都很慢，是兩個問題", short: "推論最佳化觀念", summary: "看懂時間和 GPU 記憶體花在哪裡，並判斷該不該自己架設。", path: "lessons/07-model-basics-and-rag/06-inference-optimization-concepts.html", codePath: "code/07-model-basics-and-rag/06-inference-optimization-concepts" },
          ],
        },
        // 還沒有課的單元只會出現在首頁的「規劃中」，沒有連結
        { code: "後續", title: "獨立實戰 Repo（Go／TS）：真實 API、Queue、MCP、pgvector、Trace 標註與 Promptfoo", lessons: [] },
      ],
    },
  ],
  reference: [
    { title: "Pattern 速查表", summary: "要選架構或設計工具時看這張", path: "reference/patterns.html" },
    { title: "術語表", summary: "課程用語的定義", path: "reference/glossary.html" },
    { title: "Evals 常見問題速查", summary: "做評估時卡住，來這裡找答案", path: "reference/evals-faq.html" },
    { title: "OWASP 2026 風險速查", summary: "檢查 LLM 應用與 agent 的安全風險時看這張", path: "reference/owasp-llm-2026.html" },
    // GitHub Pages 不會把 .md 轉成網頁，所以連到 GitHub 上的版本
    { title: "延伸資源", summary: "每一課的來源、官方文件與社群", url: "https://github.com/VagrantPi/learn-agent/blob/main/RESOURCES.md" },
  ],
};

// ---- 首頁與導覽共用的小工具 ----

const COURSE = (() => {
  // data-root 是從這一頁回到 repo 根目錄的相對路徑，所以放在任何子路徑下都能用
  const root = new URL(`${document.documentElement.dataset.root || "."}/`, location.href);
  const url = (path) => new URL(path, root).href;
  const page = (href) => new URL(href).pathname.replace(/\/index\.html$/, "/");
  const lessonsOf = (module) => module.units.flatMap((unit) => unit.lessons);
  return {
    url,
    isHere: (path) => page(url(path)) === page(location.href),
    lessonsOf,
    /** 所有課程依閱讀順序排列，並附上所屬的模組與單元。 */
    lessons: CURRICULUM.modules.flatMap((module) => module.units.flatMap((unit) => unit.lessons.map((lesson) => ({ ...lesson, module, unit })))),
    /** 有課可以讀的模組。 */
    openModules: CURRICULUM.modules.filter((module) => lessonsOf(module).length > 0),
    /** 建立元素：el("a", { href, className }, 子元素或文字…) */
    el: (tag, props = {}, ...children) => {
      const node = Object.assign(document.createElement(tag), props);
      node.append(...children);
      return node;
    },
  };
})();
