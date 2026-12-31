// A helper script that works off to the side, so a heavy job never makes the page stutter. Ask it for a job by name, and it promises an answer.
export function aside(file) {
  let helper = null, asked = 0; const waiting = new Map(), stop = why => { helper?.terminate(); helper = null; for (const [, no] of waiting.values()) no(new Error(why)); waiting.clear(); };
  const ask = (...job) => {
    if (!helper) {
      helper = new Worker(file, { type: 'module' });
      helper.onmessage = ({ data: [id, answer, wrong] }) => { const [yes, no] = waiting.get(id); waiting.delete(id); wrong ? no(new Error(wrong)) : yes(answer); };
      helper.onerror = e => stop(e.message ?? 'the helper would not start');
    }
    return new Promise((yes, no) => { waiting.set(++asked, [yes, no]); helper.postMessage([asked, ...job]); });
  };
  ask.stop = () => stop('stopped'); return ask;
}
