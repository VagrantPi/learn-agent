// 安裝成 App：註冊離線功能，並在首頁顯示安裝方式。
{
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register(COURSE.url("sw.js"), { updateViaCache: "none" }).catch(() => {}); // 失敗時只是不能離線閱讀
  }

  const slot = document.getElementById("install"); // 只有首頁有
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (slot && !standalone) {
    const { el } = COURSE;
    const show = (...content) => {
      slot.replaceChildren(el("h2", {}, "安裝成 App"), el("p", {}, "從主畫面直接開啟，沒有網址列，離線也能讀。"), ...content);
      slot.hidden = false;
    };
    // iPad 會自稱 Mac，用觸控點數分辨
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

    if (ios) {
      show(
        el("ol", {},
          el("li", {}, "用 Safari 開啟這一頁，點「分享」"),
          el("li", {}, "選「加入主畫面」"),
          el("li", {}, "如果有「以網頁 App 開啟」，保持開啟，再點「加入」")),
        el("p", { className: "soft" }, "App 的學習進度和 Safari 分開記錄，安裝後會從零開始。"),
      );
    } else if (/Android/.test(navigator.userAgent)) {
      show(el("p", {}, "打開瀏覽器選單，選「安裝應用程式」或「加到主畫面」，再選「安裝」。"));
    }

    // Chrome、Edge 等瀏覽器確認可以安裝時才會發出這個事件
    addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      const button = el("button", { type: "button" }, "安裝");
      button.onclick = async () => {
        button.disabled = true; // 每個事件只能用一次
        await event.prompt();
        const { outcome } = await event.userChoice;
        if (outcome !== "accepted") slot.hidden = true;
      };
      show(button);
    });
    addEventListener("appinstalled", () => show(el("p", {}, "已安裝，可以從主畫面或應用程式清單開啟。")));
  }
}
