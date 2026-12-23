// 離線閱讀。有網路時一律拿最新版，離線或太慢才用上次存下來的內容，所以改了課文不必更新版本號。
// 這個檔案要放在根目錄，service worker 只能管理自己所在資料夾底下的頁面。

self.document = { documentElement: { dataset: {} } }; // curriculum.js 會讀 data-root，這裡沒有頁面，補一個空的
importScripts("assets/curriculum.js"); // 新增課程時這個檔案會變，瀏覽器就會重新安裝並快取新的課

const CACHE = "learn-agent-v1";
const SLOW = 3000; // 毫秒。超過就先顯示快取
const ROOT = COURSE.url("");
const PAGES = ["", ...COURSE.lessons.map((lesson) => lesson.path), ...CURRICULUM.reference.flatMap((ref) => ref.path ?? [])].map(COURSE.url);

/** 同一頁只存一份：去掉參數與錨點，index.html 視為資料夾。 */
const keyOf = (href) => {
  const url = new URL(href);
  return url.origin + url.pathname.replace(/\/index\.html$/, "/");
};

const download = async (href) => {
  const response = await fetch(href, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${response.status} ${href}`);
  await (await caches.open(CACHE)).put(keyOf(href), response.clone());
  return response;
};

/** 下載所有頁面，再從 HTML 找出用到的樣式、腳本與圖片。任何一個失敗就不算安裝完成，下次開啟會重試。 */
const downloadAll = async () => {
  const files = new Set();
  await Promise.all(PAGES.map(async (page) => {
    const html = await (await download(page)).text();
    for (const [, link] of html.matchAll(/(?:src|href)="([^"#?]+\.(?:css|js|png|svg|webmanifest))"/g)) {
      const { href } = new URL(link, page);
      if (href.startsWith(ROOT)) files.add(href);
    }
  }));
  await Promise.all([...files].map(download));
};

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(downloadAll());
});

self.addEventListener("activate", (event) => {
  // 同網域可能有其他專案，只清掉自己的舊快取
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith("learn-agent-") && name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

const offlinePage = () => new Response(
  `<!DOCTYPE html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>目前離線</title><p>目前離線，這一頁還沒有存下來。<p><a href="${ROOT}">回課程首頁</a>`,
  { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
);

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(ROOT)) return;

  const network = fetch(request, { cache: "no-cache" }).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE)).put(keyOf(request.url), response.clone()).catch(() => {}); // 空間不足時仍要顯示頁面
    return response;
  });
  event.waitUntil(network.catch(() => {})); // 已經先顯示快取時，仍讓下載完成，下次就是新版

  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(keyOf(request.url));
    if (!saved) return network.catch((error) => { if (request.mode === "navigate") return offlinePage(); throw error; });
    const slow = new Promise((resolve) => setTimeout(resolve, SLOW, saved));
    return Promise.race([network.catch(() => saved), slow]);
  })());
});
