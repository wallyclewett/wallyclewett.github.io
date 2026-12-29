// The helper on Deno's cloud: its shelf, its timer (every ten minutes) and its front door.
import { door, timer } from './helper.js';
const kv = await Deno.openKv(Deno.env.get('SHELF_AT') || undefined), through = async (bytes, how) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer());
const shelf = { // packed, because one entry can hold no more than 64 KB
  async get(k) { const { value } = await kv.get([k]); return value ? new TextDecoder().decode(await through(value, new DecompressionStream('gzip'))) : null; },
  async put(k, text, seconds) { await kv.set([k], await through(new TextEncoder().encode(text), new CompressionStream('gzip')), seconds ? { expireIn: seconds * 1000 } : undefined); },
  async names(start) { const found = []; for await (const { key } of kv.list({ prefix: [] })) if (key[0].startsWith(start)) found.push(key[0]); return found; },
  drop: k => kv.delete([k]),
};
export const env = { shelf, inbox: Deno.env.get('INBOX'), key: Deno.env.get('KEY') };
if (import.meta.main) { Deno.cron('work out the day', '*/10 * * * *', () => timer(env)); Deno.serve(req => door(req, env)); }
