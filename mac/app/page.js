// Runs in the Mac app's window just before the page does: see Page.swift. The page is the website's own and knows nothing of the app, so this tells the app what it needs to know, and does what the menus ask.
{
  const tell = news => webkit.messageHandlers.mac.postMessage(news), root = document.documentElement, one = id => document.getElementById(id);

  // Keeping the screen awake is up to the switch in the View menu, so the page doesn't get to ask.
  Object.defineProperty(navigator, 'wakeLock', { value: undefined });

  // What's switched off, and knots or km/h: the wind in the menu bar goes by them too, so it hears them now and whenever one changes.
  const KEEP = ['off', 'unit'], keep = () => tell({ keep: Object.fromEntries(KEEP.map(k => [k, localStorage.getItem(k) ?? ''])) }), set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (KEEP.includes(k)) keep(); };
  keep();

  // With no internet, the copy of the tide tables from last time is as good as a new one.
  const ask = fetch; globalThis.fetch = (what, how) => ask(what, !navigator.onLine && /^tides\//.test(what) ? { ...how, cache: 'force-cache' } : how);

  // The window's title goes light and dark with the page.
  let dark = null; new MutationObserver(() => { if (dark !== (dark = root.dataset.theme === 'dark')) tell({ dark }); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  // View > Today and View > Tomorrow. The card at the top right swaps the two days, and it's a way `back` while tomorrow's on show. The menu ticks whichever it is.
  let day = null; const isBack = () => !!one('other')?.classList.contains('back'), look = () => { if (day !== (day = isBack())) tell({ day: +day }); };
  globalThis.mac = { day(n) { if (one('card')?.open) one('card').close(); if (isBack() !== !!n) one('other')?.click(); } };

  // It's ready once it has been drawn.
  addEventListener('DOMContentLoaded', () => { look(); if (one('other')) new MutationObserver(look).observe(one('other'), { attributes: true, attributeFilter: ['class'] }); requestAnimationFrame(() => requestAnimationFrame(() => tell({ ready: true }))); });
}
