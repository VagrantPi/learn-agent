// trace(容器, {名稱: {steps: [[決定者 "code"|"model", 說明]], sum}})：切換比較不同架構的執行過程
function trace(root, runs) {
  const row = document.createElement("div"), out = document.createElement("div");
  row.className = "row"; out.setAttribute("aria-live", "polite");
  const show = (name) => {
    for (const b of row.children) b.setAttribute("aria-pressed", b.textContent === name);
    const ol = document.createElement("ol"), p = document.createElement("p");
    for (const [by, text] of runs[name].steps) {
      const li = document.createElement("li"), who = document.createElement("b"), what = document.createElement("span");
      li.className = by; who.textContent = by === "model" ? "模型決定" : "程式碼決定"; what.textContent = text;
      li.append(who, what); ol.append(li);
    }
    p.textContent = runs[name].sum;
    out.replaceChildren(ol, p);
  };
  for (const name of Object.keys(runs)) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = name; b.onclick = () => show(name); row.append(b);
  }
  root.append(row, out);
  show(Object.keys(runs)[0]);
}
