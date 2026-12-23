// 程式碼上色。用法：<pre data-lang="json">，可用的值是 json、http、ts、sh。沒有標示或標示 text 就不上色。
// 只替文字包上 <span>，不改內容，所以複製出來的程式碼不變。沒有 JavaScript 時仍可閱讀。
{
  // 依序比對，排在前面的優先。JSON、HTTP 標頭與 TypeScript 的寫法不衝突，共用同一組規則
  const CODE = [
    ["indent", /(?<=\n)[ \t]+/], // 讓 <b> 的底色不蓋到行首縮排
    ["url", /https?:\/\/[^\s"'`]+/],
    ["comment", /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
    ["key", /"(?:[^"\\\n]|\\.)*"(?=\s*:)|[A-Za-z_$][\w$-]*(?=\??:)/],
    ["string", /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`/],
    ["keyword", /(?<!\.)\b(?:as|async|await|break|catch|const|continue|else|export|for|function|if|import|in|let|new|of|return|throw|try|type|typeof|while|GET|POST)\b/],
    ["value", /\b(?:true|false|null|undefined)\b|\b\d[\d_.]*\b/],
    ["name", /[A-Za-z_$][\w$]*(?=\()|\b[A-Z][a-z]\w*/],
  ];
  const SHELL = [
    ["comment", /#[^\n]*/],
    ["string", /"[^"\n]*"|'[^'\n]*'/],
    ["name", /^\w+/],
    ["key", /(?<=\s)--?\w[\w-]*/],
  ];
  const GRAMMARS = { json: CODE, http: CODE, ts: CODE, sh: SHELL };

  for (const pre of document.querySelectorAll("pre[data-lang]")) {
    const grammar = GRAMMARS[pre.dataset.lang];
    if (!grammar) continue;
    const pattern = new RegExp(grammar.map(([kind, re]) => `(?<${kind}>${re.source})`).join("|"), "gm");
    // 逐一處理文字節點，保留 <b> 這類標示重點的標籤
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.data, parts = [];
      let end = 0;
      for (const match of text.matchAll(pattern)) {
        const kind = Object.keys(match.groups).find((name) => match.groups[name] !== undefined);
        parts.push(text.slice(end, match.index), Object.assign(document.createElement("span"), { className: `hl-${kind}`, textContent: match[0] }));
        end = match.index + match[0].length;
      }
      node.replaceWith(...parts, text.slice(end));
    }
  }
}
