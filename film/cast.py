# Makes the film's cast from the app's own figures: the same drawings and movement, without their round badges or their water, and with colours of their own.
import os, re
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, '../wallyweather/'); s = open(W + 'action.js').read()
def swap(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:90]); s = s.replace(a, b)
s = re.sub(r"^import .*\n", '', s, flags=re.M); s = s.replace('export ', '')
s = s[:s.index('/* ---------- On the page ---------- */')]
INK, FOAM, FAR, LIT = "c.fillStyle = C.ink;", "c.fillStyle = C.foam;", "c.fillStyle = C.shade;", "c.fillStyle = C.board;"
swap("const below = (top, edge = 60) => c => { c.moveTo(-1, edge); for (let x = -1; x <= 49; x++) c.lineTo(x, top(x)); c.lineTo(49, edge); c.closePath(); };", "const below = (top, edge = 60, a = -60, b = 110) => c => { c.moveTo(a, edge); for (let x = a; x <= b; x++) c.lineTo(x, top(x)); c.lineTo(b, edge); c.closePath(); };")
swap("// whatever's under the water shows fainter", "// whatever's under the water shows fainter") if False else None
# the far arm and the far legs are a lighter ink, not see-through
swap("c.clip(); fill(c, strength, draw); c.restore(); });", "c.clip(); c.fillStyle = strength === .62 ? C.shade : C.ink; fill(c, strength === .62 ? 1 : strength, draw); c.restore(); });")
swap("  fill(c, .6, c => limb(c, leg(-1)));", f"  {FAR} fill(c, 1, c => limb(c, leg(-1))); {INK}")
swap("  fill(c, .56, c => { arm(d)(c); thigh(e)(c); });", f"  {FAR} fill(c, 1, c => {{ arm(d)(c); thigh(e)(c); }}); {INK}")
swap("fill(c, .75, c => limb(c, leg(2.6, .12 + .05 * look)));", f"{FAR} fill(c, 1, c => limb(c, leg(2.6, .12 + .05 * look))); {INK}")
# one orange thing each: the goggles' strap, the paddle's blade, the dog's collar, the surfboard (the same one on the sandbank) and the boat's flag
swap("  erase(c, .75, c => { // the strap of the goggles", f"  {LIT} fill(c, 1, c => {{ // the strap of the goggles")
swap("  const past = near.map(", f"  {INK} const past = near.map(")
swap("  fill(c, 1, c => { oar(c); limb(c, low); ball(c, see(grip), 1.7); });", f"  fill(c, 1, c => {{ oar(c); limb(c, low); ball(c, see(grip), 1.7); }}); {LIT} fill(c, 1, c => limb(c, [see(shaft(.72), .9), see(shaft(.8), 2.2), see(shaft(.97), 1.9)])); {INK}")
swap("  erase(c, 1, ear(.6)); fill(c, 1, ear(0)); erase(c, 1, c => ball(c, face(2.3, -1), .62));", f"  c.save(); c.beginPath(); body(c); c.clip(); {LIT} fill(c, 1, c => limb(c, [[...at(W, 4.1, -4.9 + .6 * nod), .72], [...at(W, 7.4, 4.4 + .3 * nod), .72]])); c.restore();\n  {FAR} fill(c, 1, ear(.34)); {INK} fill(c, 1, ear(0)); c.fillStyle = C.eye; fill(c, 1, c => ball(c, face(2.3, -1), .5)); {INK}")

# --- the swimmer: navy, with white water
swap("  fill(c, 1, c => foam(c, x => top(x) - .4, gone, head + 5", f"  {FOAM} fill(c, 1, c => foam(c, x => top(x) - .4, gone, head + 5")
swap("  glints(c, gone, [[36.5, .95, 5, 0], [43, 1.3, 7, 11]]);\n  behind(c, .28, below(top)); behind(c, .2, below(x => 39 - .8 * chop(.8 * (x + gone) + 2)));\n", "")
swap("function swim(c, t) {", f"function swim(c, t) {{ {INK}")
swap("gone, head + 5, head + 7, x => { const far = head + 5 - x; return ease(0, 5, far) * (.6 + .9 * ease(20, 38, far)); }", "gone, head + 5, head + 26, x => { const far = head + 5 - x; return ease(0, 5, far) * (.6 + .9 * ease(20, 44, far)) * ease(58, 42, far); }")
swap("for (const [x, late, size] of [[2.4, 0, .95], [5.4, .5, .7]])", "for (const [x, late, size] of [[-9.5, 0, 1.25], [-6, .5, .95], [-12.5, .28, .8]])")
# --- the paddler
swap("function paddle(c, t) {", f"function paddle(c, t) {{ {INK}")
swap("  fill(c, 1, c => {\n    foam(c, x => top(x) + .5, gone, nose - 5, 40", f"  {FOAM} fill(c, 1, c => {{\n    foam(c, x => top(x) + .5, gone, nose - 5, 46")
swap("return .75 * ease(0, 4, far) * (1 - .55 * ease(4, 18, far)); });", "return .75 * ease(0, 4, far) * (1 - .55 * ease(4, 18, far)) * ease(46, 34, far); });")
swap("  glints(c, gone, [[43.5, 1.2, 6, 0]]);\n  behind(c, .28, below(x => top(x) - .4)); behind(c, .2, below(x => 43.5 - .7 * chop(.8 * (x + gone) + 2)));\n", "")
# --- the boat: white sails, navy hull, a flag in the app's wind colour
swap("  fill(c, .45, c => { // wind in the air, behind the sails", f"  {FOAM} if (C.badge) fill(c, .45, c => {{ // wind in the air, behind the sails")
swap("    erase(c, 1, whole); fill(c, strength, whole); cut(.45, .8,", "    erase(c, 1, whole); c.fillStyle = strength < 1 ? C.jib : C.sail; fill(c, 1, whole); cut(C.seam, .8,")
swap("  erase(c, 1, c => limb(c, mast.map(p => [...p, 1.1])));", f"  erase(c, 1, c => limb(c, mast.map(p => [...p, 1.1]))); {INK}")
swap("    const flag = side => u => at([-1.1 - 6.2 * u, 33.2 + side * (1 - u) + .5 * u * sin(TAU * (u - 1.4 * t)), -1.6 * u]); line(c, flag(-1), 8); line(c, u => flag(1)(1 - u), 8, 'lineTo'); c.closePath();\n", "")
swap("  erase(c, .6, below(top));\n  // White water:", f"  c.fillStyle = C.flag; fill(c, 1, c => {{ const flag = side => u => at([-1.1 - 6.2 * u, 33.2 + side * (1 - u) + .5 * u * sin(TAU * (u - 1.4 * t)), -1.6 * u]); line(c, flag(-1), 8); line(c, u => flag(1)(1 - u), 8, 'lineTo'); c.closePath(); }}); {FOAM}\n  erase(c, .6, below(top));\n  // White water:")
swap("  glints(c, gone, [[42, 1.12, 5, 0], [45.6, 1.4, 7, 11]]);\n  behind(c, .28, below(top)); behind(c, .2, below(x => 43.4 - chop(.8 * (x + gone) + 1.8)));\n", "")
# --- the dog, on the line instead of its own wet sand
swap("function walk(c, t) {", f"function walk(c, t) {{ {INK}")
a = s.index("  // Wet sand, with its prints, and the edge of a wave running up and back."); b = s.index("}\n", s.index("behind(c, .22, below(edge));")); s = s[:a] + s[b:]
# --- the sandbank: sand, a board, and white water round it
swap("function bank(c, t) {", f"function bank(c, t) {{ {INK}")
swap("  fill(c, 1, c => { line(c, u => board(.5 * u), 24);", "  c.fillStyle = C.board; fill(c, 1, c => { line(c, u => board(.5 * u), 24);")
swap("  for (const pen of [erase, fill]) pen(c, pen === fill ? .6 : 1, below(sand));", f"  c.fillStyle = C.sand; for (const pen of [erase, fill]) pen(c, 1, below(sand, 60, -1, 49)); {INK}")
swap("  erase(c, 1, below(crest));\n", f"  erase(c, 1, below(crest, 90, -6, 54)); {FOAM}\n")
swap("high = 5 * ease(.05, .45, u)", "high = 5 * ease(50, 41, W) * ease(.05, .45, u)")
swap("crest(50 * u - 1) - .5 - .9 * lump(50 * u + 12 * p, 6) * (.35 + .65 * run)]", "crest(50 * u - 1) - (.5 + .9 * lump(50 * u + 12 * p, 6) * (.35 + .65 * run)) * ease(-1, 5, 50 * u - 1) * ease(49, 42, 50 * u - 1)]")
swap("crest(x) + .35 + .3 * high", "crest(x) + .35 * ease(-1, 5, x) * ease(49, 42, x) + .3 * high")
swap("  behind(c, .3, below(crest)); behind(c, .24, below(x => 26.4 - .5 * sin(TAU * (x / 25 + 2 * p)) - .3 * sin(TAU * (x / 11 + 3 * p))));\n", "")
# --- the surfer: a whole wave, with a long back, in the colour of the sea that day
swap("  fill(c, .42, c => slab(c, 0, END, 0)); fill(c, .12, c => slab(c, 0, END, .4));\n  fill(c, .2, c => ribbon(c, 1.3, 4.9, 26, 0, none, v => -5.5 * sin(PI * v) ** .8)); // the far side of the barrel\n",
"""  const hump = x => BACK.at(x), crest = []; for (let u = 3.35; u <= END - .16; u += .03) crest.push(at(1, u));
  c.fillStyle = C.far; fill(c, 1, c => ribbon(c, 1.1, 5, 30, 0, none, v => -5.5 * sin(PI * v) ** .8)); // the far side of the barrel
  c.fillStyle = C.wave; fill(c, 1, c => { c.moveTo(-130, 62); for (let x = -130; x < crest[0][0]; x += 2) c.lineTo(x, hump(x) - .4 * chop(.7 * x + gone) * ease(-130, -60, x)); for (const [x, y] of crest) c.lineTo(x, y); for (let u = END - .16; u >= 0; u -= .03) c.lineTo(...at(0, u)); c.lineTo(56, 62); c.closePath(); });
  c.fillStyle = C.glow; fill(c, .5, c => { line(c, v => at(0, 1.5 + (END - 1.5) * v), 40); line(c, v => at(.34 * sin(PI * v) ** .6, END + (1.5 - END) * v), 40, 'lineTo'); c.closePath(); }); // light through the thin part
  c.fillStyle = C.foam;
""")
swap("  const body = (c, g = 0) => { for (const l of [leg(1), leg(-1), front, rear]) limb(c, l, g);", "  const rider = (c, g = 0) => { for (const l of [leg(1), leg(-1), front, rear]) limb(c, l, g);")
swap("  erase(c, 1, c => { board(c, .8); body(c, .8); });\n  fill(c, 1, c => {\n    // White water peels", "  c.fillStyle = C.foam; fill(c, 1, c => {\n    // White water peels")
swap("    board(c); body(c);\n    for (let i = 0; i < 9; i++)", "    for (let i = 0; i < 9; i++)")
swap("(.6 + .7 * k) * (1 - age) ** .7); } // spray off the tail\n  });\n", "(.6 + .7 * k) * (1 - age) ** .7); } // spray off the tail\n  });\n  c.fillStyle = C.board; fill(c, 1, c => board(c)); erase(c, 1, c => rider(c, .5)); c.fillStyle = C.ink; fill(c, 1, c => rider(c));\n")
head = """// Made by cast.py from the app's own action.js: the same figures and movement, without their badges or their water.
// Every figure is drawn in units, 48 to its box. LINE is the height of the water (or sand) it's on, and surface(name, x, t) the shape of the water round it.
"""
tail = """
// The back of the surfer's wave: from flat water, a long way behind, up to where the crest takes over.
const BACK = (() => { const p = [[-130, 39.5], [-95, 38.6], [-62, 34.6], [-34, 25.6], [-14, 15.2], [1.5, 9.9], [7, 8.0]], n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => !i ? 0 : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return { at(x) { if (x <= p[0][0]) return p[0][1]; let i = 1; while (i < n - 1 && x > p[i][0]) i++; const [a, b] = [p[i - 1], p[i]], h = b[0] - a[0], u = (x - a[0]) / h, v = u * u, w = v * u; return (2 * w - 3 * v + 1) * a[1] + (w - 2 * v + u) * h * m[i - 1] + (3 * v - 2 * w) * b[1] + (w - v) * h * m[i]; } }; })();
export const C = { ink: '#0a2233', shade: '#456171', eye: '#dfeaf0', foam: '#ffffff', sail: '#ffffff', jib: '#dbe9f2', seam: .3, flag: '#ff7a3d', sand: '#ecd7ab', board: '#ff7a3d', wave: '#2b7c9c', far: '#1d5f7d', glow: '#8fd0d6', badge: false };
export const LINE = { surf: 39.5, swim: 28, paddle: 38, sail: 37, walk: 37.6, bank: 39.6 };
export const surface = { swim: (x, t) => -.8 * chop(x + RUN * t), paddle: (x, t) => -.7 * chop(x + RUN * t + 1.5 * sin(TAU * (t / 2.5 - .3))), sail: (x, t) => -chop(x + RUN * t), surf: (x, t) => -.55 * chop(x + 1.25 * RUN * t), bank: () => 0, walk: () => 0 };
export const back = x => BACK.at(x);
export const figures = { surf, swim, paddle, sail, bank, walk };
export { chop, ease, chance, lump, TAU, DEG };
"""
s = s.replace("const calm", "const calm_", 1) if 'const calm ' in s else s
open(os.path.join(HERE, 'src/cast.js'), 'w').write(head + s + tail); print('cast.js', len(s))
