// Обычный скрипт в <head>: ставит дизайн и тему до первой отрисовки, чтобы экран не мигал.
globalThis.DESIGNS = ['tetrad', 'line', 'penal'];
globalThis.applyTheme = () => {
  let t = 'auto', d = '';
  try { t = localStorage.getItem('konspekt.theme') || t; d = localStorage.getItem('konspekt.design'); } catch { /* без памяти браузера – по умолчанию */ }
  const root = document.documentElement.dataset;
  root.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
  root.design = DESIGNS.includes(d) ? d : DESIGNS[0];
};
applyTheme();
