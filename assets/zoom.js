// 點課文的圖片，用整個螢幕看。單手就能操作：點一下放大那個地方，拖曳移動，再點一下還原。也可以兩指縮放。
{
  const { el } = COURSE;
  const MAX = 6, TAP = 2.5; // 最大倍率、點一下的倍率
  const image = el("img", { draggable: false });
  const close = el("button", { type: "button", className: "viewer-close", onclick: () => viewer.close() }, "✕");
  close.setAttribute("aria-label", "關閉圖片");
  const viewer = el("dialog", { className: "viewer" }, image, close);
  viewer.setAttribute("aria-label", "全螢幕圖片");
  document.body.append(viewer);

  let opener; // 被點的按鈕，關閉後回到它
  let base = { width: 0, height: 0 }; // 倍率 1 時的大小
  let scale = 1, x = 0, y = 0; // x、y 是圖片中心離螢幕中心的距離

  const draw = () => {
    const limit = (value, size, screen) => { const max = Math.max(0, (size * scale - screen) / 2); return Math.min(max, Math.max(-max, value)); };
    x = limit(x, base.width, innerWidth);
    y = limit(y, base.height, innerHeight);
    // 直接改寬度，不用 transform 放大，SVG 的字才會清楚
    image.style.width = `${base.width * scale}px`;
    image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
  };
  const fit = () => {
    const { width, height } = opener;
    const ratio = Math.min(innerWidth / width, innerHeight / height);
    base = { width: width * ratio, height: height * ratio };
    scale = 1; x = 0; y = 0;
    draw();
  };
  /** 以螢幕上的一點為中心縮放，那一點底下的內容不會移動。 */
  const zoomAt = (clientX, clientY, factor) => {
    const next = Math.min(MAX, Math.max(1, scale * factor)), k = next / scale;
    const cx = clientX - innerWidth / 2, cy = clientY - innerHeight / 2;
    x = cx - (cx - x) * k; y = cy - (cy - y) * k; scale = next;
    draw();
  };

  // ---- 手勢 ----

  const pointers = new Map();
  let start = null, moved = false;
  const gesture = () => {
    const [a, b = a] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  viewer.addEventListener("pointerdown", (event) => {
    if (event.target === close) return;
    if (pointers.size === 0) { moved = false; start = { x: event.clientX, y: event.clientY, target: event.target }; }
    if (pointers.size === 2) return; // 第三根手指不算
    viewer.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) moved = true;
  });
  viewer.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture();
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) moved = true; // 手指輕微晃動仍算點一下
    if (!moved) return;
    x += after.x - before.x; y += after.y - before.y;
    zoomAt(after.x, after.y, before.distance ? after.distance / before.distance : 1);
  });
  viewer.addEventListener("pointerup", (event) => {
    if (!pointers.delete(event.pointerId) || moved || start.target !== image) return;
    zoomAt(event.clientX, event.clientY, scale > 1 ? 1 / scale : TAP);
  });
  viewer.addEventListener("pointercancel", (event) => pointers.delete(event.pointerId));
  // 等 click 才關閉。在 pointerup 就關的話，click 會落到底下的連結
  viewer.addEventListener("click", (event) => { if (event.target !== close && !moved && start?.target === viewer) viewer.close(); });
  viewer.addEventListener("wheel", (event) => { event.preventDefault(); zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY / 300)); }, { passive: false });
  viewer.addEventListener("gesturestart", (event) => event.preventDefault()); // Safari 的整頁縮放
  addEventListener("resize", () => { if (viewer.open) fit(); });

  viewer.addEventListener("close", () => {
    pointers.clear();
    opener.button.focus({ preventScroll: true });
    const { top, bottom } = opener.button.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) opener.button.scrollIntoView({ block: "center" }); // 看圖時轉過手機，頁面位置可能跑掉
  });

  for (const img of document.querySelectorAll("main img")) {
    const button = el("button", { type: "button", className: "zoom" });
    button.setAttribute("aria-haspopup", "dialog");
    button.onclick = () => {
      opener = { button, width: Number(img.getAttribute("width")), height: Number(img.getAttribute("height")) };
      image.src = img.src; image.alt = img.alt;
      viewer.showModal();
      fit();
    };
    img.replaceWith(button);
    button.append(img);
  }
}
