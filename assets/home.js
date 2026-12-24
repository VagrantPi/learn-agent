// 首頁：依 curriculum.js 產生統計、模組區塊、速查與 Roadmap。
{
  const { el, url } = COURSE;
  const slot = (id) => document.getElementById(id);
  const refreshers = [];
  const external = { target: "_blank", rel: "noopener" };

  // ---- 統計，以及開始或繼續學習 ----

  refreshers.push(() => {
    const stat = (value, label) => el("li", {}, el("b", {}, String(value)), label);
    slot("stats").replaceChildren(
      stat(COURSE.openModules.length, "個模組"),
      stat(COURSE.lessons.length, "課"),
      stat(PROGRESS.count(COURSE.lessons), "課已完成"),
    );
    const resumed = PROGRESS.resume(COURSE.lessons);
    const next = resumed ?? COURSE.lessons.find((lesson) => !PROGRESS.isDone(lesson.code)); // 沒有紀錄時，從第一課開始
    const spot = next && PROGRESS.position(next.code);
    const reading = Number.isFinite(spot?.percent) ? el("span", { className: "spot" }, `讀到 ${spot.percent}%${spot.title ? `・${spot.title}` : ""}`) : "";
    slot("resume").replaceChildren(...(next
      ? [el("a", { className: "resume", href: url(next.path) }, el("small", {}, resumed ? "繼續學習" : "開始學習"), el("span", { className: "code-badge" }, next.code), el("b", {}, next.title), reading)]
      : []));
  });

  // ---- 模組 ----

  const lessonRow = (lesson) => {
    const state = el("span", { className: "state" });
    refreshers.push(() => { state.textContent = PROGRESS.isDone(lesson.code) ? "✓ 已完成" : ""; });
    const tags = el("span", { className: "tags" });
    if (lesson.codePath) tags.append(el("code", { title: lesson.codePath }, "code/"));
    tags.append(state);
    return el("li", {}, el("a", { href: url(lesson.path) },
      el("span", { className: "code-badge" }, lesson.code),
      el("span", { className: "name" }, el("b", {}, lesson.title), el("span", {}, lesson.summary)),
      tags));
  };

  const moduleCard = (module) => {
    const lessons = COURSE.lessonsOf(module);
    const bar = el("progress", { max: lessons.length });
    bar.setAttribute("aria-label", `${module.label} 完成進度`);
    const count = el("span");
    refreshers.push(() => {
      const done = PROGRESS.count(lessons);
      bar.value = done;
      count.textContent = `${done} / ${lessons.length} 課`;
    });
    return el("details", { className: "module", id: module.id, open: true },
      el("summary", {},
        el("span", { className: "module-badge" }, module.label),
        el("h2", {}, module.title),
        el("p", {}, module.summary),
        el("span", { className: "module-progress" }, bar, count)),
      ...module.units.filter((unit) => unit.lessons.length > 0).map((unit) => el("section", { id: `unit-${unit.code}` },
        el("h3", {}, `${unit.code}｜`, el("a", { href: unit.sourceUrl, ...external }, unit.title)),
        el("ul", { className: "lessons" }, ...unit.lessons.map(lessonRow)))));
  };
  slot("modules").append(...COURSE.openModules.map(moduleCard));

  // ---- 速查 ----

  slot("reference-list").append(...CURRICULUM.reference.map((ref) => el("li", {},
    el("a", ref.path ? { href: url(ref.path) } : { href: ref.url, ...external }, el("b", {}, ref.title), el("span", {}, ref.summary)))));

  // ---- Roadmap：只有文字，沒有連結 ----

  const planned = CURRICULUM.modules.flatMap((module) => {
    const units = module.units.filter((unit) => unit.lessons.length === 0);
    if (units.length === 0 && module.status !== "planned") return [];
    return [el("li", {}, el("b", {}, `${module.label}｜${module.title}`), ...units.map((unit) => el("span", {}, `${unit.code}｜${unit.title}`)))];
  });
  slot("roadmap-list").append(...planned);
  slot("roadmap").hidden = planned.length === 0;

  const refresh = () => refreshers.forEach((update) => update());
  PROGRESS.onChange(refresh);
  refresh();

  // 從麵包屑連過來時，區塊是剛剛才產生的，要自己捲過去
  const jump = () => {
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target) return;
    const module = target.closest("details");
    if (module) module.open = true;
    target.scrollIntoView();
  };
  addEventListener("hashchange", jump);
  jump();
}
