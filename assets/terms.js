// 點課文裡的術語連結，從畫面底部彈出定義，不離開正在讀的地方。內容直接讀術語表，所以只要改那一頁。
{
  const { el } = COURSE;
  const SELECTOR = 'a[href*="glossary.html#g-"]';
  const title = el("h2", {}), body = el("div", { className: "term-body" });
  const more = el("a", {}, "到術語表看");
  const close = el("button", { type: "button", autofocus: true, onclick: () => sheet.close() }, "✕ 關閉");
  const card = el("div", { className: "term-card" }, title, body, el("div", { className: "term-actions" }, more, close));
  const sheet = el("dialog", { className: "term-sheet" }, card);
  title.id = "term-title";
  body.setAttribute("aria-live", "polite");
  sheet.setAttribute("aria-labelledby", title.id);
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); }); // 點到卡片以外的地方
  sheet.addEventListener("close", () => opener.focus({ preventScroll: true })); // 有些瀏覽器點連結時不會記住焦點
  document.body.append(sheet);

  let opener; // 被點的連結，關閉後回到它
  let glossary; // 第一次點的時候才下載，之後共用
  const load = (page) => glossary ??= fetch(page).then(async (response) => {
    if (!response.ok) throw new Error(`${response.status} ${page}`);
    return new DOMParser().parseFromString(await response.text(), "text/html");
  });

  /** 顯示一個術語。讀不到內容時，照原本的連結跳過去。 */
  const show = async (link) => {
    opener = link;
    const [page, id] = link.href.split("#");
    more.href = link.href;
    title.textContent = link.textContent;
    body.replaceChildren(el("p", { className: "soft" }, "讀取中…"));
    sheet.showModal();
    try {
      const term = (await load(page)).getElementById(id);
      if (!term) throw new Error(`術語表沒有 ${id}`);
      if (more.href !== link.href) return; // 等待時已經改看另一個詞
      const rows = [];
      for (let row = term.nextElementSibling; row?.tagName === "DD"; row = row.nextElementSibling) {
        const [label, text] = row.children;
        if (label.textContent !== "首次出現") rows.push(el("p", {}, el("b", {}, label.textContent), text.textContent));
      }
      title.textContent = term.textContent;
      body.replaceChildren(...rows);
    } catch {
      glossary = undefined;
      if (sheet.open && more.href === link.href) location.href = link.href; // 已經關掉就不要再跳轉
    }
  };

  for (const link of document.querySelectorAll(`main ${SELECTOR}`)) link.setAttribute("aria-haspopup", "dialog");
  document.querySelector("main").addEventListener("click", (event) => {
    const link = event.target.closest(SELECTOR);
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // 要開新分頁時照舊
    event.preventDefault();
    show(link);
  });
}
