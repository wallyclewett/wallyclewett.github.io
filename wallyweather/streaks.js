// Wind: streaks that barely drift in light air, stride through a sailing breeze and race in a blow.
const { sin, cos, PI } = Math;

export function streaks(canvas, count) {
  const dust = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), age: Math.random(), pace: .75 + Math.random() * .6 })), c = canvas.getContext('2d');
  let W = 0, H = 0, rem = 16;
  function fit(w, h, r, dpr) { [W, H, rem] = [w, h, r]; canvas.width = W * dpr; canvas.height = H * dpr; c.scale(dpr, dpr); }
  function blow(dt, at, wind, colour) { // `dt` in seconds, `at` in milliseconds
    c.clearRect(0, 0, W, H);
    if (wind?.dir == null || wind.speed < .5) return;
    const a = (wind.dir + 180) * PI / 180, v = 7.5 * rem * (Math.min(wind.speed, 40) / 15) ** 1.5, tail = rem * (.4 + wind.speed * .15), paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const p of dust) {
      p.age += dt * (.16 + wind.speed * .012) * p.pace;
      if (p.age > 1) { p.age = 0; p.x = Math.random(); p.y = Math.random(); }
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
