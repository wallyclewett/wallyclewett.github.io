# The cloud helper

Not live yet. It's a small program for a free cloud account, and it does two jobs.

- **Answers.** Every ten minutes it fetches the weather once, runs the page's own rules, and keeps one small file: `/now.json`, about 4 KB, good to the end of tomorrow. A Watch, a widget or the Mac's menu bar can draw everything from that file.
- **Feedback.** `POST /feedback` takes one report: the activity, spot on or not quite, what we'd said, and any words or email the sender chose to add. It keeps only what it expects, makes the words harmless, and files each one as an issue in a private repository. It stops at 200 a day. If GitHub is down, it sends them on later.

The website and the TV app never need it. If it stops, they carry on.

| File | What it does |
|---|---|
| `answers.js` | Works out the file of answers |
| `feedback.js` | Checks a report and writes it up |
| `helper.js` | The timer and the front door |
| `deno.js` | Fits it to Deno's cloud |
| `test.mjs` | Tries it all on a made-up day, with a pretend GitHub |

Test it with `node helper/test.mjs`. Nothing leaves your computer.

## To put it live

1. Make a private repository for the feedback.
2. Make a GitHub key (a fine-grained token) that can reach only that repository, with permission to write issues.
3. On Deno Deploy, link this repository and start from `helper/deno.js`.
4. Add two settings there: `INBOX`, the private repository as `owner/name`, and `KEY`, marked secret.

The key goes straight from GitHub into Deno's settings. Never put it in this repository, which is public.
