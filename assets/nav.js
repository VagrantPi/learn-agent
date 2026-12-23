// 課程目錄：寬螢幕固定在左側，窄螢幕收成頁首的一行。課程清單只寫在這裡。
{
  const MODULES = [
    ["Module 0：Agent 基礎與工作流", [
      ["lessons/00-foundations/01-workflow-vs-agent.html", "workflow 還是 agent"],
      ["lessons/00-foundations/02-augmented-llm.html", "augmented LLM"],
      ["lessons/00-foundations/03-prompt-chaining.html", "Prompt chaining"],
      ["lessons/00-foundations/04-routing.html", "Routing"],
      ["lessons/00-foundations/05-parallelization.html", "Parallelization"],
      ["lessons/00-foundations/06-orchestrator-workers.html", "Orchestrator-workers"],
      ["lessons/00-foundations/07-evaluator-optimizer.html", "Evaluator-optimizer"],
      ["lessons/00-foundations/08-agent-loop.html", "agent 迴圈"],
      ["lessons/00-foundations/09-tool-design.html", "工具設計"],
      ["lessons/00-foundations/10-support-agent.html", "客服 agent 作品"],
    ]],
    ["Module 1：Tool 設計、Context 與 MCP", [
      ["lessons/01-tool-context-mcp/01-tool-naming-and-scoping.html", "工具的範圍與命名"],
      ["lessons/01-tool-context-mcp/02-tool-response-design.html", "工具回傳設計"],
      ["lessons/01-tool-context-mcp/03-eval-driven-tool-iteration.html", "用 eval 改進工具"],
    ]],
  ];
  const REFERENCE = [["reference/patterns.html", "Pattern 速查表"], ["reference/glossary.html", "術語表"]];

  const root = new URL("..", document.currentScript.src); // nav.js 在 assets/，往上一層是課程根目錄
  const here = location.pathname;
  const isHere = (path) => new URL(path, root).pathname === here;

  // 本頁小節：替每個 h2 補上 id
  const sections = [...document.querySelectorAll("main h2")].map((h, i) => {
    h.id ||= `s${i + 1}`;
    return h;
  });

  const link = (path, text, prefix = "") => {
    const a = document.createElement("a");
    a.href = new URL(path, root).href;
    a.textContent = prefix + text;
    if (isHere(path)) a.setAttribute("aria-current", "page");
    return a;
  };

  const list = document.createElement("div");
  list.className = "toc-list";
  list.append(link("index.html", "課程首頁"));
  const head = (text) => Object.assign(document.createElement("p"), { textContent: text });
  let number = 0; // 編號跨模組連續
  const addLesson = ([path, title]) => {
    list.append(link(path, title, `${++number}. `));
    if (isHere(path) && sections.length) {
      const sub = document.createElement("div");
      sub.className = "toc-sub";
      for (const h of sections) {
        const a = document.createElement("a");
        a.href = `#${h.id}`;
        a.textContent = h.textContent;
        sub.append(a);
      }
      list.append(sub);
    }
  };
  for (const [title, lessons] of MODULES) {
    list.append(head(title));
    lessons.forEach(addLesson);
  }
  list.append(head("複習"), ...REFERENCE.map(([path, title]) => link(path, title)));

  const toc = document.createElement("details");
  toc.className = "toc";
  const summary = document.createElement("summary");
  summary.textContent = "課程目錄";
  toc.append(summary, list);
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "課程目錄");
  nav.append(toc);
  document.body.prepend(nav);

  // 寬螢幕永遠展開，窄螢幕預設收起
  const wide = matchMedia("(min-width: 1100px)");
  const sync = () => { toc.open = wide.matches; };
  wide.addEventListener("change", sync);
  sync();
  list.addEventListener("click", (e) => { if (e.target.closest("a") && !wide.matches) toc.open = false; });

  // 標出正在讀的小節
  const subLinks = [...list.querySelectorAll(".toc-sub a")];
  if (subLinks.length) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const a of subLinks) a.classList.toggle("on", a.hash === `#${entry.target.id}`);
      }
    }, { rootMargin: "0px 0px -70% 0px" });
    sections.forEach((h) => observer.observe(h));
  }
}
