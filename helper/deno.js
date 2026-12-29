// The helper on Deno's cloud. With INBOX and KEY set it takes in feedback, and that's all it needs.
// Later, for a Watch or widgets: add a database and set ANSWERS to anything, and it also works out the day every ten minutes.
import { door, timer } from './helper.js';
export const env = { inbox: Deno.env.get('INBOX'), key: Deno.env.get('KEY') };
if (Deno.env.get('ANSWERS')) {
  const kv = await Deno.openKv(Deno.env.get('SHELF_AT') || undefined), through = async (bytes, how) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer());
  env.shelf = { // packed, because one entry can hold no more than 64 KB
    async get(k) { const { value } = await kv.get([k]); return value ? new TextDecoder().decode(await through(value, new DecompressionStream('gzip'))) : null; },
    async put(k, text) { await kv.set([k], await through(new TextEncoder().encode(text), new CompressionStream('gzip'))); },
  };
  if (import.meta.main) Deno.cron('work out the day', '*/10 * * * *', () => timer(env));
}
if (import.meta.main) Deno.serve(req => door(req, env));
