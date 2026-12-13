// The browser clock follows the workstation's local time, including after sleep.
(() => {
  const key = 'themeOverrideUntil';
  let timer;
  function refresh() {
    const now = new Date();
    const hour = now.getHours();
    const day = hour >= 6 && hour < 18;
    const boundary = new Date(now);
    boundary.setHours(hour < 6 ? 6 : day ? 18 : 30, 0, 0, 0);
    const scheduled = day ? 'light' : 'dark';
    const alternative = day ? 'dark' : 'light';
    let theme = scheduled;
    try {
      if (localStorage.getItem(key) === String(boundary.getTime())) theme = alternative;
    } catch { /* Automatic switching still works with storage disabled. */ }
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
      window.dispatchEvent(new Event('clockthemechange'));
    }
    clearTimeout(timer);
    timer = setTimeout(refresh, Math.min(60000, boundary - now));
    return { scheduled, boundary };
  }
  window.toggleClockTheme = () => {
    const { scheduled, boundary } = refresh();
    try {
      if (document.documentElement.dataset.theme === scheduled) localStorage.setItem(key, String(boundary.getTime()));
      else localStorage.removeItem(key);
      refresh();
    } catch {
      document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      window.dispatchEvent(new Event('clockthemechange'));
    }
  };
  for (const event of ['pageshow', 'focus', 'storage']) window.addEventListener(event, refresh);
  document.addEventListener('visibilitychange', refresh);
  refresh();
})();
