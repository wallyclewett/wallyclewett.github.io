// Wind: streaks that barely drift in light air, stride through a sailing breeze and race in a blow.
const { sin, cos, PI } = Math;

export function streaks(canvas, count) {
  const dust = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), age: Math.random(), pace: .75 + Math.random() * .6 })), c = canvas.getContext('2d');
  let W = 0, H = 0, rem = 16;
  function fit(w, h, r, dpr) { [W, H, rem] = [w, h, r]; canvas.width = W * dpr; canvas.height = H * dpr; c.scale(dpr, dpr); }
  function blow(dt, at, winds, colour) { // `dt` in seconds, `at` in milliseconds. `winds` is one, or a few from the top down, each with how far down it goes (`to`)
    c.clearRect(0, 0, W, H);
    const all = [winds].flat().map(w => w?.dir == null || w.speed < .5 ? { ...w, v: 0 } : { ...w, a: (w.dir + 180) * PI / 180, v: 7.5 * rem * (Math.min(w.speed, 40) / 15) ** 1.5, tail: rem * (.4 + w.speed * .15) });
    if (!all.some(w => w.v)) return;
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const p of dust) {
      const { speed = 0, a, v, tail } = all.find(w => !(p.y * H > w.to));
      p.age += dt * (.16 + speed * .012) * p.pace;
      if (p.age > 1) { p.age = 0; p.x = Math.random(); p.y = Math.random(); }
      if (!v) continue;
      const b = a + .17 * sin(p.y * 7 + p.x * 4 + at / 4200), dx = sin(b), dy = -cos(b);
      p.x = (p.x + dx * v * p.pace * dt / W + 1) % 1; p.y = (p.y + dy * v * p.pace * dt / H + 1) % 1;
      const x = p.x * W, y = p.y * H, fade = sin(p.age * PI), len = tail * p.pace * fade;
      if (fade < .1) continue;
      paths.forEach((path, i) => { path.moveTo(x, y); path.lineTo(x - dx * len * (1 - i * .33), y - dy * len * (1 - i * .33)); });
    }
    c.strokeStyle = colour; c.lineCap = 'round';
    paths.forEach((path, i) => { c.globalAlpha = [.25, .4, .7][i]; c.lineWidth = rem * [.07, .1, .13][i]; c.stroke(path); });
  }
  return { fit, blow };
}
