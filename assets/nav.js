// 導覽：側欄目錄、麵包屑、上一課／下一課、完成按鈕與閱讀位置。課程清單在 curriculum.js。
{
  const { el, url, isHere } = COURSE;
  const here = COURSE.lessons.findIndex((lesson) => isHere(lesson.path));
  const lesson = COURSE.lessons[here]; // 不是課程頁時為 undefined
  const main = document.querySelector("main");

  // 本頁小節：替每個 h2 補上 id
  const sections = lesson ? [...main.querySelectorAll("h2")].map((h, i) => {
    h.id ||= `s${i + 1}`;
    return h;
  }) : [];

  // ---- 側欄：寬螢幕固定在左側，窄螢幕收成頁首的一行 ----

  const refreshers = []; // 進度改變時要更新的部分
  const link = (path, ...content) => {
    const a = el("a", { href: url(path) }, ...content);
    if (isHere(path)) a.setAttribute("aria-current", "page");
    return a;
  };
  const lessonLink = (item) => {
    const mark = el("span", { className: "mark" });
    refreshers.push(() => {
      const done = PROGRESS.isDone(item.code);
      mark.textContent = done ? "✓" : "";
      if (done) mark.setAttribute("aria-label", "已完成"); else mark.removeAttribute("aria-label");
      mark.setAttribute("role", done ? "img" : "presentation");
    });
    return link(item.path, el("span", { className: "code-badge" }, item.code), el("span", {}, item.short), mark);
  };

  const list = el("div", { className: "toc-list" }, link("index.html", "課程首頁"));
  for (const module of COURSE.openModules) {
    const lessons = COURSE.lessonsOf(module);
    const units = module.units.filter((unit) => unit.lessons.length > 0);
    const count = el("span", { className: "count" });
    refreshers.push(() => { count.textContent = `${PROGRESS.count(lessons)} / ${lessons.length}`; });
    const group = el("details", { className: "toc-module", open: module === lesson?.module },
      el("summary", {}, el("span", {}, el("small", {}, module.label), module.title), count));
    for (const unit of units) {
      if (units.length > 1) group.append(el("p", {}, `${unit.code}｜${unit.title}`));
      for (const item of unit.lessons) {
        group.append(lessonLink(item));
        if (item.code === lesson?.code && sections.length) {
          group.append(el("div", { className: "toc-sub" }, ...sections.map((h) => el("a", { href: `#${h.id}` }, h.textContent))));
        }
      }
    }
    list.append(group);
  }
  list.append(el("p", {}, "速查"), ...CURRICULUM.reference.filter((ref) => ref.path).map((ref) => link(ref.path, ref.title)));

  const toc = el("details", { className: "toc" }, el("summary", {}, "課程目錄"), list);
  const nav = el("nav", {}, toc);
  nav.setAttribute("aria-label", "課程目錄");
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

  // ---- 麵包屑 ----

  const reference = CURRICULUM.reference.find((ref) => ref.path && isHere(ref.path));
  if (lesson || reference) {
    const crumbs = lesson
      ? [["index.html", "首頁"], [`index.html#${lesson.module.id}`, lesson.module.label], ...(lesson.module.units.length > 1 ? [[`index.html#unit-${lesson.unit.code}`, lesson.unit.code]] : []), [null, lesson.code]]
      : [["index.html", "首頁"], ["index.html#reference", "速查"], [null, reference.title]];
    const trail = el("nav", { className: "crumbs" }, el("ol", {}, ...crumbs.map(([path, text]) => {
      const item = el("li", {}, path ? el("a", { href: url(path) }, text) : text);
      if (!path) item.setAttribute("aria-current", "page");
      return item;
    })));
    trail.setAttribute("aria-label", "麵包屑");
    nav.after(trail);
  }

  // ---- 頁尾：標記完成、上一課與下一課 ----

  if (lesson) {
    const blocks = [...main.children]; // 課文的每一段，不含下面加上的頁尾
    PROGRESS.visit(lesson.code);

    const button = el("button", { type: "button", onclick: () => {
      PROGRESS.toggle(lesson.code);
      if (PROGRESS.isDone(lesson.code)) PROGRESS.setPosition(lesson.code);
    } });
    const note = el("p", { className: "soft" });
    refreshers.push(() => {
      const done = PROGRESS.isDone(lesson.code);
      button.textContent = done ? "✓ 已完成本課" : "標記本課完成";
      button.setAttribute("aria-pressed", done);
      note.textContent = PROGRESS.isPersistent() ? "" : "這個瀏覽器無法儲存進度，離開本頁後就不會保留。";
    });

    const step = (target, direction) => {
      if (!target) return el("span");
      const unit = target.module === lesson.module ? "課" : "模組"; // 跨模組時明確標出來
      return el("a", { href: url(target.path), rel: direction === "上一" ? "prev" : "next" },
        el("small", {}, `${direction}${unit} · ${target.code}`), el("b", {}, target.title));
    };
    const pager = el("nav", { className: "pager" }, step(COURSE.lessons[here - 1], "上一"), step(COURSE.lessons[here + 1], "下一"));
    pager.setAttribute("aria-label", "上一課與下一課");
    const end = el("div", { className: "lesson-end" }, button, note, pager);
    main.append(end);

    // ---- 閱讀位置：記「第幾節、第幾段、段落內的比例」，轉向或改版後仍然對得上 ----

    const groups = [[]]; // 每一節的段落。第 0 組是第一個 h2 之前的內容
    for (const block of blocks) {
      if (block.tagName === "H2") groups.push([]);
      groups.at(-1).push(block);
    }
    const line = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; // 目錄列的下緣，視為正在讀的那一行

    let spot; // 目前的位置。在開頭或結尾時沒有
    const remember = (value) => { spot = value; PROGRESS.setPosition(lesson.code, value); };
    /** 捲到指定的位置。課文改版後找不到那一節時，回傳 false。 */
    const goTo = (target) => {
      const group = groups[target?.section];
      const block = group?.[target.block] ?? group?.[0]; // 段落變少時，回到那一節的開頭
      if (!block) return false;
      const rect = block.getBoundingClientRect();
      scrollTo({ top: scrollY + rect.top + rect.height * (Number(target.ratio) || 0) - line(), behavior: "instant" });
      return true;
    };

    const record = () => {
      const y = line();
      const atEnd = end.getBoundingClientRect().top < innerHeight;
      if (atEnd || scrollY < innerHeight / 2) return remember(undefined);
      const index = Math.max(0, blocks.findLastIndex((block) => block.getBoundingClientRect().top <= y + 1));
      const block = blocks[index], rect = block.getBoundingClientRect();
      const section = groups.findIndex((group) => group.includes(block));
      const top = main.getBoundingClientRect().top;
      remember({
        section,
        block: groups[section].indexOf(block),
        ratio: rect.height ? Math.min(1, Math.max(0, (y - rect.top) / rect.height)) : 0,
        percent: Math.round(100 * (y - top) / (end.getBoundingClientRect().top - top)),
        title: section > 0 ? groups[section][0].textContent : "",
      });
    };

    const saved = PROGRESS.position(lesson.code);
    if (!location.hash && goTo(saved)) {
      spot = saved;
      history.scrollRestoration = "manual"; // 重新整理時，不讓瀏覽器再捲一次
      addEventListener("load", () => setTimeout(() => { history.scrollRestoration = "auto"; }), { once: true });

      const toast = el("div", { className: "toast" }, el("span", {}, "已回到上次讀到的地方"),
        el("button", { type: "button", onclick: () => {
          toast.remove();
          remember(undefined);
          scrollTo({ top: 0, behavior: "instant" });
        } }, "從頭開始"));
      toast.setAttribute("role", "status");
      document.body.append(toast);
      setTimeout(() => toast.remove(), 8000);
    }

    // 手機轉向後文字重排，同樣的捲動距離會變成別段，所以捲回原來那段
    let width = innerWidth;
    addEventListener("resize", () => {
      if (innerWidth === width) return; // 只有網址列收合時，寬度不變
      width = innerWidth;
      goTo(spot);
    });

    let timer;
    addEventListener("scroll", () => { clearTimeout(timer); timer = setTimeout(record, 300); }, { passive: true });
    // 手機常直接關掉背景分頁，所以切走時先存；沒捲動過就不用存
    const flush = () => { if (timer) { clearTimeout(timer); record(); } };
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
    addEventListener("pagehide", flush);
  }

  const refresh = () => refreshers.forEach((update) => update());
  PROGRESS.onChange(refresh);
  refresh();
}
