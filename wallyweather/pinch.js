// Zooming by hand: two fingers, a trackpad's pinch, a tap or click twice, and a mouse's wheel where the page itself has nowhere to scroll.
// A wheel works over the words on the map too. `start` hears a pinch begin, `by` how far it's got (2 is twice the size), and `end` when it's let go. `step(n)` is one level: 1 closer in, -1 further out, 0 whichever makes sense.
export function pinch(box, { start, by, end, step }) {
  const gap = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  let wide = 0, tap = null, before = null, twice = 0;
  box.addEventListener('touchstart', e => {
    if (e.touches.length === 2) { wide = gap(e.touches); tap = before = null; start(); } else if (!wide) tap = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
  }, { passive: true });
  box.addEventListener('touchmove', e => {
    if (tap && Math.hypot(e.touches[0].clientX - tap.x, e.touches[0].clientY - tap.y) > 12) tap = before = null; // that's a scroll
    if (!wide) return;
    e.preventDefault(); if (e.touches.length > 1) by(gap(e.touches) / wide);
  }, { passive: false }); // or the browser zooms the whole page
  const lift = e => {
    if (wide) { if (e.touches.length < 2) { wide = 0; end(); } return; }
    if (!tap || e.type === 'touchcancel' || e.timeStamp - tap.t > 300) { tap = before = null; return; }
    if (before && tap.t - before.t < 320 && Math.hypot(tap.x - before.x, tap.y - before.y) < 40) { before = null; twice = e.timeStamp; e.preventDefault(); step(0); } else before = { ...tap, t: e.timeStamp };
    tap = null;
  };
  for (const n of ['touchend', 'touchcancel']) box.addEventListener(n, lift, { passive: false });
  for (const n of ['gesturestart', 'gesturechange']) box.addEventListener(n, e => e.preventDefault()); // Safari's own name for a pinch
  box.addEventListener('dblclick', e => { if (e.timeStamp - twice > 700) step(0); });
  let size = 1, done, last = 0;
  box.parentElement.addEventListener('wheel', e => {
    if (e.ctrlKey) { // a trackpad's pinch
      e.preventDefault(); if (!done) { size = 1; start(); }
      by(size *= Math.exp(-e.deltaY * (e.deltaMode ? .3 : .011))); clearTimeout(done); done = setTimeout(() => { done = null; end(); }, 160);
    } else if (document.documentElement.scrollHeight <= innerHeight && Math.abs(e.deltaY) > 3) {
      if (e.timeStamp - last > 260) step(e.deltaY > 0 ? -1 : 1); // a trackpad sends a long tail of these, so the next waits for a pause
      last = e.timeStamp;
    }
  }, { passive: false });
}
