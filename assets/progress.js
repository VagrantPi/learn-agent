// 學習進度，只存在這個瀏覽器的 localStorage。讀寫失敗時改用記憶體，頁面照常運作。
const PROGRESS = (() => {
  const KEY = "learn-agent:progress";
  let memory = { done: [], last: null };
  let persistent = true;
  const listeners = [];
  const notify = () => listeners.forEach((listener) => listener());

  const load = () => {
    if (!persistent) return memory;
    let raw;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      persistent = false; // 瀏覽器封鎖了儲存空間
      return memory;
    }
    try {
      const data = JSON.parse(raw);
      return { done: Array.isArray(data?.done) ? data.done : [], last: data?.last ?? null };
    } catch {
      return { done: [], last: null }; // 內容損壞，當作沒有紀錄
    }
  };
  const save = (state) => {
    memory = state;
    try {
      if (persistent) localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      persistent = false;
    }
    notify();
  };

  // 其他分頁有變動，或用上一頁返回時，重新顯示
  addEventListener("storage", (event) => { if (event.key === KEY || event.key === null) notify(); });
  addEventListener("pageshow", (event) => { if (event.persisted) notify(); });

  const isDone = (code) => load().done.includes(code);
  return {
    isDone,
    count: (lessons) => { const { done } = load(); return lessons.filter((lesson) => done.includes(lesson.code)).length; },
    toggle: (code) => {
      const state = load();
      save({ ...state, done: state.done.includes(code) ? state.done.filter((c) => c !== code) : [...state.done, code] });
    },
    visit: (code) => save({ ...load(), last: code }),
    /** 接下來該讀的課：最後讀的那課還沒完成就回去，否則找它後面第一個未完成的。沒有紀錄或全部完成時為 undefined。 */
    resume: (lessons) => {
      const { last } = load();
      const start = lessons.findIndex((lesson) => lesson.code === last);
      if (start < 0) return undefined;
      return [...lessons.slice(start), ...lessons.slice(0, start)].find((lesson) => !isDone(lesson.code));
    },
    isPersistent: () => { load(); return persistent; },
    onChange: (listener) => listeners.push(listener),
  };
})();
