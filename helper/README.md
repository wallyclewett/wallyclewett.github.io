# The feedback helper

Not live yet. It's a small program for a free cloud account. The website's "Send feedback" card posts to it, and it files each report as an issue in a private repository.

It keeps only what it expects: the activity, spot on or not quite, what we'd said, and any words or email the sender chose to add. It makes those words harmless, takes no more than 20 reports a minute and 100 a day, and stores nothing itself. If GitHub is down it says so, and the sender's browser tries again later.

The website and the TV app never need it. If it stops, they carry on.

| File | What it does |
|---|---|
| `feedback.js` | Checks a report and writes it up |
| `helper.js` | The front door, and a timer for later |
| `answers.js` | For later: works out one small file for a Watch, widgets or the menu bar |
| `deno.js` | Fits it to Deno's cloud |
| `test.mjs` | Tries it all on a made-up day, with a pretend GitHub |

Test it with `node helper/test.mjs`. Nothing leaves your computer.

## To put it live

`helper/` and `deno.json` need to be on `main` first, because that's the branch Deno runs.

1. **The list.** On GitHub, make a new repository and choose Private. Call it `wally-feedback`.
2. **The key.** On GitHub, click your picture, then Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
   - Repository access: "Only select repositories", then `wally-feedback`.
   - Permissions, under Repository permissions: Issues, "Read and write".
   - Generate it and copy it. GitHub shows it once.
3. **The helper.** Go to [console.deno.com](https://console.deno.com) and sign in with GitHub. Make an organisation when asked (its name goes in the helper's address), then New App, and pick this repository. Before you create it, choose Edit Environment Variables and add two:
   - `INBOX`: your GitHub name, a slash, then `wally-feedback`.
   - `KEY`: the key you copied, marked secret.
4. **The switch.** Put the helper's address, ending in `/feedback`, in `HELPER` at the top of `wallyweather/feedback.js`, and release the page. Until then the page never asks.

The key goes straight from GitHub into Deno. Never put it in this repository, which is public. The address isn't a secret.

If the key runs out or leaks, delete it on GitHub, make another, and paste that into Deno.

## Later: answers for small screens

Give the app a database on Deno and add a setting called `ANSWERS` with anything in it. Every ten minutes the helper then fetches the weather once, runs the page's own rules, and keeps one small file, `/now.json`, good to the end of tomorrow.
