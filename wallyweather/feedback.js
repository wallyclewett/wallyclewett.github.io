// Asks whether a rating matched real life, and sends the answer to the helper in helper/, which files it in a private list.
// It sends what you pick or type, and the weather that was on show: not your name, and not where you are.
const HELPER = ''; // the helper's address, ending in /feedback. While it's empty the page never asks
export const asking = !!HELPER;

const WAYS = { better: 'Better', worse: 'Worse', lighter: 'Lighter', windier: 'Windier', gusty: 'Gustier', rough: 'Rougher', flat: 'Flatter', small: 'Smaller waves', big: 'Bigger waves', shallow: 'Too shallow', deep: 'Too deep', shade: 'No shade yet', sun: 'Too hot', cold: 'Too cold', busy: 'Too crowded', cloud: 'Cloud in the way', plain: 'Not much colour', wet: 'Too wet', soft: 'Soft sand', bites: 'Nothing biting' };
const CHOICES = {
  surf: ['better', 'worse', 'small', 'big', 'windier', 'busy'],
  swim: ['better', 'worse', 'rough', 'flat', 'windier', 'busy'],
  paddle: ['better', 'worse', 'windier', 'rough', 'shallow', 'busy'],
  sail: ['better', 'worse', 'lighter', 'windier', 'gusty', 'rough'],
  bank: ['better', 'worse', 'shallow', 'deep', 'windier', 'busy'],
  boat: ['better', 'worse', 'windier', 'gusty', 'rough', 'shallow'],
  fish: ['better', 'worse', 'bites', 'windier', 'sun', 'busy'],
  stroll: ['better', 'worse', 'sun', 'windier', 'wet', 'busy'],
  run: ['better', 'worse', 'sun', 'windier', 'wet', 'busy'],
  bike: ['better', 'worse', 'windier', 'gusty', 'sun', 'busy'],
  play: ['better', 'worse', 'sun', 'wet', 'windier', 'busy'],
  walk: ['better', 'worse', 'soft', 'sun', 'windier', 'busy'],
  pool: ['shade', 'sun', 'cold', 'busy'],
  sunrise: ['better', 'worse', 'cloud', 'plain'],
  sunset: ['better', 'worse', 'cloud', 'plain'],
  moonrise: ['better', 'worse', 'cloud'],
};

/* ---------- Sending ---------- */
// Each answer waits in the browser until the helper has it, so none is lost at a beach with no signal.
const UNSENT = 'wally-unsent';
let queue = [], sending = null; try { queue = JSON.parse(localStorage.getItem(UNSENT)) ?? []; } catch { /* nothing saved */ }
const keep = () => { try { localStorage.setItem(UNSENT, JSON.stringify(queue.slice(-10))); } catch { /* private mode, or full */ } };
export const sendOn = async () => !asking || !queue.length || (sending ??= send().finally(() => { sending = null; })); // true once they've all gone
async function send() {
  try {
    while (queue.length) {
      const { ok, status } = await fetch(HELPER, { method: 'POST', body: JSON.stringify(queue[0]), signal: AbortSignal.timeout(15000) });
      if (!ok && status !== 400 && status !== 413) return false; // full, or having a moment
      queue.shift(); keep();
    }
    return true;
  } catch { return false; } // no signal
}

/* ---------- Asking ---------- */
const drafts = {}; // what's been started, in case the card is closed halfway
export const typing = about => !!drafts[about]?.words;
// `about` is an activity, or 'sunset' and the like, or 'app' for anything at all. `times` are the moments you can answer for, as [time, name], and `facts` gives what the page says for one. With only one to answer for, it needs no name.
export function ask(box, about, times, facts) {
  const app = about === 'app', part = c => box.querySelector(c), d = drafts[about] ??= { step: app ? 'how' : 'ask', at: times[0][0], how: new Set(), words: '', from: '' }, called = () => times.find(([t]) => t === d.at)?.[1];
  if (!times.some(([t]) => t === d.at)) d.at = times[0][0]; // started on another day
  const ready = () => { part('.send').disabled = !d.how.size && !d.words.trim(); };
  const draw = focus => {
    box.innerHTML = d.step === 'ask' ? `<p>Did we get it right?</p>${times[0][1] ? `<select aria-label="When">${times.map(([t, name]) => `<option value="${t}"${t === d.at ? ' selected' : ''}>${name}</option>`).join('')}</select>` : ''}
        <div class="pair"><button class="big" type="button" data-press="yes">Spot on</button><button class="big" type="button" data-press="no">Not quite</button></div>`
      : `${app ? '' : `<p>What was it like${d.at && called() ? ` at ${called()}` : ''}?</p><div class="chips">${CHOICES[about].map(k => `<button class="chip" type="button" aria-pressed="${d.how.has(k)}" data-way="${k}">${WAYS[k]}</button>`).join('')}</div>`}
        <label>${app ? 'What should we fix, change or add?' : 'Anything else? You don’t have to'}<textarea name="words" rows="${app ? 4 : 2}" maxlength="600"></textarea></label>
        <label>Email, only if you want a reply<input name="from" type="email" pattern="\\S+@\\S+\\.\\S+" title="Such as name@example.com" maxlength="120" autocomplete="email"></label>
        <div class="pair">${app ? '' : '<button class="big" type="button" data-press="back">Back</button>'}<button class="big send" type="button" data-press="send">Send</button></div>
        <p class="small">This goes to a private list with the weather on show, not your name or where you are.</p>`;
    if (d.step === 'how') { part('textarea').value = d.words; part('input').value = d.from; ready(); }
    if (focus) part(focus).focus();
  };
  const done = async was => {
    queue.push({ about, was, how: [...d.how], words: d.words.trim(), from: d.from.trim(), ...facts(d.at), on: 'web', app: new Date(document.lastModified).toLocaleDateString('en-CA') });
    keep(); delete drafts[about];
    box.innerHTML = '<p role="status" tabindex="-1">Sending</p>'; const said = part('p'); said.focus();
    said.textContent = await sendOn() ? 'Thanks. That helps.' : 'Thanks. It’ll go as soon as it can.';
  };
  box.onclick = ({ target }) => {
    const b = target.closest('button'), { press, way } = b?.dataset ?? {};
    if (way) { const on = !d.how.has(way); d.how[on ? 'add' : 'delete'](way); b.setAttribute('aria-pressed', on); ready(); }
    else if (press === 'no') { d.step = 'how'; draw('.chip'); }
    else if (press === 'back') { d.step = 'ask'; draw('button'); }
    else if (press === 'yes') { d.how.clear(); d.words = d.from = ''; done('yes'); }
    else if (press && part('input').reportValidity()) done(app ? 'note' : 'no');
  };
  box.oninput = ({ target }) => { if (target.name) { d[target.name] = target.value; ready(); } else d.at = +target.value; };
  draw();
}
