// The helper on Cloudflare. wrangler.jsonc, at the top of the repository, says how it runs and which list it files into. KEY is a secret, kept only in Cloudflare's settings.
import { door } from './helper.js';
const clean = key => key?.replace(/[^!-~]/g, ''); // a space picked up in pasting would stop the key working, and an odd character would put all of it in Cloudflare's log
export default { fetch: (req, { INBOX: inbox, KEY: key }) => door(req, { inbox, key: clean(key) }) };
