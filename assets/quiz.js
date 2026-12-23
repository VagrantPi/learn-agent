// quiz(容器, 選項[], [{q, a: 正解索引, why, options?}])：作答後立即回饋，最後顯示分數
// 題目有自己的 options 時，優先使用它
function quiz(root, options, items) {
  const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? "", className: cls ?? "" });
  const start = () => {
    let done = 0, right = 0;
    const list = el("ol"), score = el("p");
    score.setAttribute("role", "status");
    items.forEach((item, n) => {
      const choices = item.options ?? options;
      const li = el("li"), row = el("div", "", "row"), why = el("p", "", "why");
      why.setAttribute("role", "status");
      choices.forEach((text, i) => {
        const b = el("button", text);
        b.type = "button";
        b.onclick = () => {
          const ok = i === item.a;
          [...row.children].forEach((x, j) => { x.disabled = true; if (j === item.a) x.classList.add("right"); });
          if (!ok) b.classList.add("wrong");
          why.textContent = (ok ? "答對。" : `正解是「${choices[item.a]}」。`) + item.why;
          done++; right += ok;
          if (done === items.length) {
            score.textContent = `答對 ${right} / ${items.length} 題。 `;
            const again = el("button", "重做一次");
            again.type = "button"; again.onclick = start;
            score.append(again);
          }
        };
        row.append(b);
      });
      li.append(el("p", `${n + 1}. ${item.q}`), row, why);
      list.append(li);
    });
    root.replaceChildren(list, score);
  };
  start();
}
